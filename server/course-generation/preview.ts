import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { isQuizChoice, quizIds } from '../../shared/learning.ts'
import { scoreQuiz } from '../teaching/grading.ts'
import { selectLesson } from './catalog.ts'
import { configuredExamples } from './configured-examples.ts'
import { validateGenerated, type Draft } from './protocol.ts'

const previewExamples = {
  'function-call': {
    label: '第 09 课交互实验',
    blocks: [configuredExamples.functionCall],
  },
  inventory: {
    label: '组件复用验证 · 库存对象',
    blocks: [configuredExamples.inventoryTree, configuredExamples.inventory],
  },
}

export async function startPreview(
  draft: Draft,
  example?: keyof typeof previewExamples,
) {
  const target = selectLesson(draft.course, draft.lesson.id)
  const exampleLabel = example && previewExamples[example].label
  if (example) {
    if (draft.lesson.id !== 'lesson-09' || draft.origin !== 'edited')
      throw new Error('实验验收预览需要第 09 课的离线校订稿。')
    const blocks = [...draft.lesson.blocks]
    const replaceable = blocks.flatMap((block, index) =>
      draft.stages[index] === 'experiment' && block.type === 'concept'
        ? [index]
        : [],
    )
    if (replaceable.length < previewExamples[example].blocks.length)
      throw new Error('离线校订稿缺少预览所需的手工推演块。')
    previewExamples[example].blocks.forEach((block, index) => {
      const position = replaceable[index]
      const id = blocks[position].id
      blocks[position] =
        block.type === 'configured-lab'
          ? { ...block, id, experimentId: id + '-r' + draft.revision + '-e' }
          : { ...block, id }
    })
    draft = {
      ...draft,
      lesson: { ...draft.lesson, blocks },
      capabilityGaps: [],
    }
    validateGenerated(draft, target, draft.revision)
  }
  const result = await build({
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
          new URL('../../src/course-preview/main.ts', import.meta.url),
        ),
        name: 'DraftLessonPreview',
        fileName: 'preview',
        cssFileName: 'preview',
        formats: ['es'],
      },
    },
  })
  const [bundle] = Array.isArray(result) ? result : [result]
  if (!('output' in bundle)) throw new Error('未生成本地预览页面。')
  const assets = new Map(
    bundle.output.map((entry) => [
      '/' + entry.fileName,
      {
        body: entry.type === 'asset' ? entry.source : entry.code,
        type: entry.fileName.endsWith('.css') ? 'text/css' : 'text/javascript',
      },
    ]),
  )
  const html =
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>课程草稿预览</title><link rel="stylesheet" href="/preview.css"><div id="app"></div><script type="module" src="/preview.js"></script></html>'
  const payload = JSON.stringify({
    lesson: draft.lesson,
    revision: draft.revision,
    origin: draft.origin,
    authoredBy: draft.authoredBy,
    review: draft.review,
    exampleLabel,
    capabilityGaps: draft.capabilityGaps,
    moduleTitle: target.module,
    lessonNumber: Number(target.number),
  })
  const favicon = readFileSync(
    new URL('../../public/favicon.ico', import.meta.url),
  )
  const server = createServer((request, response) => {
    const address = server.address()
    const host =
      address && typeof address === 'object' ? '127.0.0.1:' + address.port : ''
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'",
    )
    const send = (code: number, type: string, body: string | Uint8Array) => {
      response.writeHead(code, { 'Content-Type': type + '; charset=utf-8' })
      response.end(body)
    }
    if (
      request.headers.host !== host ||
      request.headers['sec-fetch-site'] === 'cross-site'
    )
      return send(403, 'text/plain', '仅允许本机同源预览。')
    if (request.method !== 'GET')
      return send(405, 'text/plain', '仅支持读取预览。')
    if (!request.url?.startsWith('/') || request.url.startsWith('//'))
      return send(400, 'text/plain', '预览地址无效。')
    const url = new URL('http://' + host + request.url)
    const asset = assets.get(url.pathname)
    if (asset) return send(200, asset.type, asset.body)
    if (url.pathname === '/') return send(200, 'text/html', html)
    if (url.pathname === '/favicon.ico')
      return send(200, 'image/x-icon', favicon)
    if (url.pathname === '/draft') return send(200, 'application/json', payload)
    if (url.pathname === '/api/lesson-feedback') {
      const question = url.searchParams.get('question') ?? ''
      const choice = url.searchParams.get('choice') ?? ''
      const block = draft.lesson.blocks.find(
        (block) =>
          (block.type === 'quiz' || block.type === 'prediction') &&
          block.questionId === question,
      )
      if (
        (block?.type === 'quiz' || block?.type === 'prediction') &&
        block.options.some(({ id }) => id === choice)
      )
        return send(
          200,
          'application/json',
          JSON.stringify({ correct: draft.grading[question] === choice }),
        )
      const published = quizIds.find((id) => id === question)
      if (published && isQuizChoice(published, choice))
        return send(
          200,
          'application/json',
          JSON.stringify({ correct: scoreQuiz(published, choice) === 1 }),
        )
    }
    return send(404, 'text/plain', '找不到预览资源。')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('无法启动本地预览。')
  console.log('课程草稿预览 http://127.0.0.1:' + address.port + '/')
  return server
}
