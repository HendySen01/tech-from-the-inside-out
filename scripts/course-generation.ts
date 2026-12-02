import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { selectLesson } from '../server/course-generation/catalog.ts'
import { generateDraft } from '../server/course-generation/generate.ts'
import { mockProvider } from '../server/course-generation/mock.ts'
import {
  deepSeekProvider,
  readLimits,
} from '../server/course-generation/provider.ts'
import { draftStore } from '../server/course-generation/store.ts'

const root = fileURLToPath(
  new URL('../.cache/course-generation/', import.meta.url),
)
const usage =
  'npm run course -- <generate|validate|preview> javascript <课次|课节ID> [--revision N] [--block ID | --new-revision] [--require-configured-lab] [--provider mock|deepseek] [--allow-paid] [--example function-call|inventory]'

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      provider: { type: 'string' },
      revision: { type: 'string' },
      block: { type: 'string' },
      example: { type: 'string' },
      'allow-paid': { type: 'boolean' },
      'new-revision': { type: 'boolean' },
      'require-configured-lab': { type: 'boolean' },
    },
  })
  const [command, course, lesson] = positionals
  if (
    positionals.length !== 3 ||
    !['generate', 'validate', 'preview'].includes(command)
  )
    throw new Error(usage)
  const example = values.example
  if (
    example !== undefined &&
    (command !== 'preview' ||
      (example !== 'function-call' && example !== 'inventory'))
  )
    throw new Error(usage)
  const revision =
    values.revision === undefined ? undefined : Number(values.revision)
  if (
    values.revision !== undefined &&
    !/^[1-9][0-9]{0,4}$/.test(values.revision)
  )
    throw new Error('草稿版本须为 1 到 99999 的整数。')
  const target = selectLesson(course, lesson)
  const store = draftStore(root, target)
  if (command !== 'generate') {
    if (
      values.provider ||
      values.block ||
      values['allow-paid'] ||
      values['new-revision'] ||
      values['require-configured-lab']
    )
      throw new Error(usage)
    const draft = revision === undefined ? store.latest() : store.load(revision)
    if (!draft) throw new Error('此课节尚无本地草稿。')
    if (command === 'validate') {
      console.log(
        JSON.stringify(
          {
            status: 'valid',
            lesson: draft.lesson.id,
            revision: draft.revision,
            review: draft.review,
            origin: draft.origin,
            ...draft.generation,
          },
          null,
          2,
        ),
      )
      return
    }
    const { startPreview } =
      await import('../server/course-generation/preview.ts')
    await startPreview(draft, example)
    return
  }
  const provider = values.provider ?? 'mock'
  if (
    !['mock', 'deepseek'].includes(provider) ||
    Boolean(values['allow-paid']) !== (provider === 'deepseek') ||
    (values.block !== undefined) !== (revision !== undefined) ||
    (values.block !== undefined &&
      (values['new-revision'] || values['require-configured-lab']))
  )
    throw new Error(usage)
  if (provider === 'deepseek') {
    const envPath = fileURLToPath(
      new URL('../.env.course-generation.local', import.meta.url),
    )
    try {
      process.loadEnvFile(envPath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        throw new Error('无法加载本项目的本地课程生成环境。', { cause: error })
    }
  }
  const controller = new AbortController()
  const cancel = () => controller.abort()
  process.on('SIGINT', cancel)
  process.on('SIGTERM', cancel)
  try {
    const result = await generateDraft({
      root,
      target,
      signal: controller.signal,
      limits: readLimits(process.env),
      model: (prior) =>
        provider === 'deepseek'
          ? deepSeekProvider(process.env)
          : mockProvider(target, prior, values.block),
      blockId: values.block,
      revision,
      newRevision: values['new-revision'],
      requireConfiguredLab: values['require-configured-lab'],
    })
    console.log(
      JSON.stringify(
        {
          status: result.status,
          lesson: result.draft.lesson.id,
          revision: result.draft.revision,
          blocks: result.draft.lesson.blocks.map(({ id, type }) => ({
            id,
            type,
          })),
          ...(result.status === 'generated' && {
            jobId: result.jobId,
            calls: result.draft.generation.attempts.length,
          }),
        },
        null,
        2,
      ),
    )
  } finally {
    process.off('SIGINT', cancel)
    process.off('SIGTERM', cancel)
  }
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : '本地课程操作失败。')
  process.exitCode = 1
}
