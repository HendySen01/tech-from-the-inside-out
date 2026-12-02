import { randomUUID } from 'node:crypto'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { draftSchema, validateGenerated, type Draft } from './protocol.ts'
import type { GenerationLesson } from './catalog.ts'

const maxDraftBytes = 256_000
const renameWait = new Int32Array(new SharedArrayBuffer(4))
const revisionName = (revision: number) =>
  'r' + String(revision).padStart(5, '0') + '.json'

export function writeJson(path: string, value: unknown) {
  const temporary = path + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600,
    })
    // Windows can hold an existing checkpoint open briefly during a scan.
    for (let retry = 0; ; retry++) {
      try {
        renameSync(temporary, path)
        break
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (retry === 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? ''))
          throw error
        Atomics.wait(renameWait, 0, 0, 10 * (retry + 1))
      }
    }
  } finally {
    rmSync(temporary, { force: true })
  }
}

function loadDraft(
  directory: string,
  target: GenerationLesson,
  revision: number,
) {
  const path = join(directory, revisionName(revision))
  if (statSync(path).size > maxDraftBytes)
    throw new Error('本地草稿超过大小上限。')
  const parsed = draftSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
  if (!parsed.success || parsed.data.revision !== revision)
    throw new Error('本地草稿格式或版本无效。')
  validateGenerated(parsed.data, target, revision)
  if (
    parsed.data.approvedBlocks?.some(
      (id) => !parsed.data.lesson.blocks.some((block) => block.id === id),
    )
  )
    throw new Error('审核标记必须引用现有内容块。')
  return parsed.data
}

export function draftStore(root: string, target: GenerationLesson) {
  const directory = join(root, 'javascript', target.number)
  return {
    load(revision: number) {
      return loadDraft(directory, target, revision)
    },
    revisions() {
      let files: string[]
      try {
        files = readdirSync(directory)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
        throw error
      }
      return files
        .filter((name) => /^r[0-9]{5}\.json$/.test(name))
        .sort()
        .reverse()
        .map((name) => Number(name.slice(1, 6)))
    },
    latest() {
      const [last] = this.revisions()
      if (last) return loadDraft(directory, target, last)
    },
    save(draft: Draft) {
      const value = draftSchema.parse(draft)
      validateGenerated(value, target, value.revision)
      if (Buffer.byteLength(JSON.stringify(value, null, 2)) + 1 > maxDraftBytes)
        throw new Error('本地草稿超过大小上限。')
      mkdirSync(directory, { recursive: true })
      // Generation holds the project lock across the existence check and rename.
      const path = join(directory, revisionName(value.revision))
      if (existsSync(path)) throw new Error('草稿版本已存在。')
      writeJson(path, value)
    },
  }
}

export async function withGenerationLock<T>(
  root: string,
  run: () => Promise<T>,
) {
  mkdirSync(root, { recursive: true })
  const path = join(root, 'generation.lock')
  let fd: number
  try {
    fd = openSync(path, 'wx', 0o600)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST')
      throw new Error('已有本地生成任务，或上次进程异常退出后遗留锁。', {
        cause: error,
      })
    throw error
  }
  try {
    writeFileSync(fd, String(process.pid))
    return await run()
  } finally {
    closeSync(fd)
    unlinkSync(path)
  }
}
