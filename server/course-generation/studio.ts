import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingMessage } from 'node:http'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { build } from 'vite'
import { ZodError } from 'zod'
import { generationCatalog, selectLesson } from './catalog.ts'
import { studioAction, performStudioAction } from './studio-actions.ts'
import { studioJobs, studioRaw, studioRuns } from './studio-history.ts'
import { draftStore } from './store.ts'
import { isQuizChoice, quizIds } from '../../shared/learning.ts'
import { scoreQuiz } from '../teaching/grading.ts'

const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><title>Course Studio</title><link rel="stylesheet" href="/studio.css"></head><body><div id="app"></div><script type="module" src="/studio.js"></script></body></html>'

async function body(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const part of request) {
    const chunk = Buffer.from(part)
    bytes += chunk.byteLength
    if (bytes > 100_000) throw new Error('请求大小超过上限。')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export async function startStudio({
  root,
  port = 0,
  allowPaid = false,
}: {
  root: string
  port?: number
  allowPaid?: boolean
}) {
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL)
    throw new Error('Course Studio 仅在本地开发环境运行。')
  const built = await build({
    configFile: false,
    envFile: false,
    envPrefix: [],
    publicDir: false,
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    plugins: [vue()],
    logLevel: 'error',
    build: {
      write: false,
      lib: {
        entry: fileURLToPath(
          new URL('../../src/course-studio/main.ts', import.meta.url),
        ),
        name: 'CourseStudio',
        fileName: 'studio',
        cssFileName: 'studio',
        formats: ['es'],
      },
    },
  })
  const [bundle] = Array.isArray(built) ? built : [built]
  if (!('output' in bundle)) throw new Error('无法编译 Course Studio。')
  const assets = new Map(
    bundle.output.map((entry) => [
      '/' + entry.fileName,
      entry.type === 'asset' ? entry.source : entry.code,
    ]),
  )
  const launchKey = randomBytes(24).toString('base64url')
  const session = randomBytes(24).toString('base64url')
  const controller = new AbortController()
  let activeLesson: string | undefined
  const server = createServer(async (request, response) => {
    const address = server.address()
    const host =
      address && typeof address === 'object' ? '127.0.0.1:' + address.port : ''
    const origin = 'http://' + host
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
    )
    const send = (status: number, type: string, data: string | Uint8Array) => {
      response.writeHead(status, { 'Content-Type': type + '; charset=utf-8' })
      response.end(data)
    }
    const json = (data: unknown, status = 200) =>
      send(status, 'application/json', JSON.stringify(data))
    if (
      request.socket.remoteAddress !== '127.0.0.1' ||
      request.headers.host !== host ||
      request.headers['sec-fetch-site'] === 'cross-site' ||
      (request.headers.origin && request.headers.origin !== origin)
    )
      return json({ error: '仅允许本机同源访问。' }, 403)
    if (!request.url?.startsWith('/') || request.url.startsWith('//'))
      return json({ error: '请求路径无效。' }, 400)
    const url = new URL(origin + request.url)
    const path = url.pathname
    const post = request.method === 'POST'
    const get = request.method === 'GET'
    if (!get && !post) return json({ error: '请求方法无效。' }, 405)
    if (post && request.headers.origin !== origin)
      return json({ error: '写入仅接受工作台同源请求。' }, 403)
    if (
      post &&
      path === '/api/session' &&
      request.headers['x-studio-launch'] === launchKey
    ) {
      return json({ session })
    }
    if (get && path === '/') return send(200, 'text/html', html)
    const asset = assets.get(path)
    if (get && asset)
      return send(
        200,
        path.endsWith('.css') ? 'text/css' : 'text/javascript',
        asset,
      )
    if (request.headers.authorization !== 'Studio ' + session)
      return json({ error: '请使用启动终端中的作者访问链接。' }, 401)
    if (get && path === '/api/catalog') {
      return json({
        lessons: generationCatalog.map(
          ({ id, number, title, module, status }) => ({
            id,
            number,
            title,
            module,
            status,
          }),
        ),
        allowPaid,
      })
    }
    try {
      const target = selectLesson(
        'javascript',
        url.searchParams.get('lesson') ?? '09',
      )
      const store = draftStore(root, target)
      const readDraft = () => {
        const revision = url.searchParams.get('revision')
        if (!revision) return store.latest()
        if (!/^[1-9][0-9]{0,4}$/.test(revision))
          throw new Error('草稿版本无效。')
        return store.load(Number(revision))
      }
      if (get && path === '/api/state') {
        const draft = readDraft()
        return json({
          draft,
          revisions: store.revisions(),
          jobs: studioJobs(root, target.id),
          runs: studioRuns(root, target.id),
          active: activeLesson === target.id,
        })
      }
      if (get && path === '/api/raw') {
        const raw = studioRaw(
          root,
          target.id,
          url.searchParams.get('job') ?? '',
          Number(url.searchParams.get('attempt') ?? '0'),
          url.searchParams.has('rejection'),
        )
        if (raw !== undefined) {
          let parseError: string | undefined
          try {
            JSON.parse(raw)
          } catch (error) {
            parseError =
              error instanceof SyntaxError ? error.message : undefined
          }
          return json({ raw, parseError })
        }
      }
      if (get && path === '/api/lesson-feedback') {
        const question = url.searchParams.get('question') ?? ''
        const choice = url.searchParams.get('choice') ?? ''
        // Draft activity IDs include the lesson number and their creation version.
        const identity =
          /^draft-js-(\d{2})-b[1-9][0-9]?-r([1-9][0-9]{0,4})-q$/.exec(question)
        if (identity) {
          const draft = draftStore(
            root,
            selectLesson('javascript', identity[1]),
          ).load(Number(identity[2]))
          const match = draft.lesson.blocks.find(
            (block) =>
              (block.type === 'quiz' || block.type === 'prediction') &&
              block.questionId === question &&
              block.options.some(({ id }) => id === choice),
          )
          if (match)
            return json({ correct: draft.grading[question] === choice })
        }
        const published = quizIds.find((id) => id === question)
        if (published && isQuizChoice(published, choice))
          return json({ correct: scoreQuiz(published, choice) === 1 })
      }
      if (post && path === '/api/action') {
        if (activeLesson)
          return json({ error: '已有生成或写入任务正在运行。' }, 409)
        if (request.headers['content-type'] !== 'application/json')
          return json({ error: '仅接受 JSON 请求。' }, 415)
        const action = studioAction.parse(await body(request))
        if (activeLesson)
          return json({ error: '已有生成或写入任务正在运行。' }, 409)
        activeLesson = target.id
        try {
          await performStudioAction(root, target, action, {
            allowPaid,
            signal: controller.signal,
          })
        } finally {
          activeLesson = undefined
        }
        return json({ saved: true })
      }
      return json({ error: '找不到资源。' }, 404)
    } catch (error) {
      const message =
        error instanceof ZodError
          ? error.issues
              .slice(0, 5)
              .map(({ path, code }) => path.join('.') + ' · ' + code)
              .join(' / ')
          : error instanceof Error && !(error as NodeJS.ErrnoException).code
            ? error.message.slice(0, 500)
            : '无法读取或保存本机草稿。'
      return json({ error: message }, 422)
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('无法启动工作台。')
  const url = 'http://127.0.0.1:' + address.port + '/'
  return {
    server,
    url,
    authorUrl: url + '#access=' + launchKey,
    abort: () => controller.abort(),
  }
}
