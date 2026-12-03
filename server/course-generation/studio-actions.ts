import { z } from 'zod'
import type { GenerationLesson } from './catalog.ts'
import { unitSchema } from './modular-protocol.ts'
import { generateModular } from './modular.ts'
import { mockProvider, mockStreamingProvider } from './mock.ts'
import { generateDraft } from './generate.ts'
import { deepSeekProvider, type ModelProvider } from './provider.ts'
import { applyBlockEdits, requireUnprotected } from './protocol.ts'
import { draftStore, withGenerationLock } from './store.ts'
import type { GenerationPersistence } from './persistence.ts'
import { knowledgeSettings } from './knowledge-library.ts'
import type { Evidence } from '../../shared/studio-references.ts'
import type { StreamProgress } from './responses-stream.ts'
import type { ModelUnit } from './modular-protocol.ts'

const block = z.string().regex(/^draft-js-\d\d-b[1-9][0-9]?$/)
const revision = z.number().int().min(1).max(99999)
const model = z.enum(['deepseek-flash', 'deepseek-v4-pro'])
const thinking = z.enum(['none', 'low', 'high', 'max'])
export const stageSetting = z.strictObject({
  model,
  thinking,
  maxTokens: z.number().int().min(2000).max(10000).optional(),
})
const settingsSchema = z.strictObject({
  provider: z.enum(['mock', 'deepseek']),
  model,
  thinking,
  output: z.enum(['chat-json', 'responses-json-schema']),
  maxTokens: z.number().int().min(2000).max(10000),
  timeout: z.number().int().min(1000).max(300000),
  retries: z.number().int().min(0).max(2),
  knowledge: knowledgeSettings.optional(),
  stages: z.partialRecord(unitSchema, stageSetting).optional(),
})
export type Settings = z.infer<typeof settingsSchema>
const generation = { settings: settingsSchema }
const blockEdit = z.strictObject({
  blockId: block,
  text: z.string().max(80_000),
})
export const studioAction = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('whole'), ...generation }),
  z.strictObject({
    kind: z.literal('modular'),
    ...generation,
    runId: z.uuid().optional(),
    only: unitSchema.optional(),
    compact: z.boolean().optional(),
    simulateFailure: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal('regenerate'),
    ...generation,
    blockId: block,
    revision,
  }),
  z.strictObject({
    kind: z.literal('edit'),
    blockId: block,
    revision,
    text: z.string().max(80_000),
  }),
  z.strictObject({
    kind: z.literal('edit-blocks'),
    revision,
    edits: z
      .array(blockEdit)
      .min(1)
      .max(24)
      .refine(
        (edits) =>
          new Set(edits.map(({ blockId }) => blockId)).size === edits.length,
        '每个内容块只能提交一次。',
      ),
  }),
  z.strictObject({
    kind: z.literal('review'),
    blockId: block.optional(),
    revision,
  }),
])

export function performStudioAction(
  root: string,
  target: GenerationLesson,
  action: z.infer<typeof studioAction>,
  options: {
    allowPaid: boolean
    signal: AbortSignal
    persistence?: GenerationPersistence
    paidProvider?: ModelProvider
    stageProvider?: (unit: ModelUnit) => ModelProvider
    evidence?: Evidence[]
    onProgress?: (unit: string | undefined, progress: StreamProgress) => void
  },
) {
  const { persistence } = options
  if (
    action.kind === 'review' ||
    action.kind === 'edit' ||
    action.kind === 'edit-blocks'
  ) {
    const execute = async () => {
      const store = persistence ?? draftStore(root, target)
      const latest = await store.latest()
      if (!latest || latest.revision !== action.revision)
        throw new Error('草稿已有新版本，请查看最新版本。')
      const next = {
        ...latest,
        revision: latest.revision + 1,
        createdAt: new Date().toISOString(),
      }
      if (action.kind === 'review') {
        if (action.blockId) {
          if (!latest.lesson.blocks.some(({ id }) => id === action.blockId))
            throw new Error('找不到内容块。')
          if (
            latest.review === 'approved' ||
            latest.approvedBlocks?.includes(action.blockId)
          )
            throw new Error('内容块已通过审核。')
          next.approvedBlocks = [
            ...(latest.approvedBlocks ?? []),
            action.blockId,
          ]
        } else {
          if (latest.review === 'approved') throw new Error('草稿已通过审核。')
          next.review = 'approved'
        }
      } else {
        const edits = action.kind === 'edit' ? [action] : action.edits
        edits.forEach(({ blockId }) => requireUnprotected(latest, blockId))
        Object.assign(next, applyBlockEdits(edits, target, latest), {
          origin: 'author-edit',
        })
      }
      await store.save(next)
    }
    return persistence ? execute() : withGenerationLock(root, execute)
  }

  const { settings } = action
  if (
    settings.provider === 'deepseek' &&
    (!options.allowPaid ||
      (action.kind === 'modular' && action.simulateFailure))
  )
    throw new Error('当前 Studio 仅允许运行离线 Mock。')
  const provider =
    settings.provider === 'deepseek' && !options.stageProvider
      ? (options.paidProvider ??
        deepSeekProvider({
          DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
          DEEPSEEK_MODEL: settings.model,
          DEEPSEEK_THINKING: settings.thinking,
          DEEPSEEK_OUTPUT_MODE: settings.output,
        }))
      : undefined
  const limits = {
    timeout: settings.timeout,
    maxTokens: settings.maxTokens,
    retries: settings.retries,
  }
  if (action.kind === 'modular')
    return generateModular({
      root,
      persistence,
      target,
      limits,
      providerName: settings.provider,
      stageTokens: settings.stages,
      signal: options.signal,
      runId: action.runId,
      compact: action.compact,
      assembleWhenComplete: settings.provider !== 'deepseek' || !action.only,
      only: action.only,
      hybrid:
        !action.compact &&
        (Boolean(settings.knowledge) ||
          (settings.provider === 'deepseek' &&
            settings.output === 'responses-json-schema')),
      evidence: options.evidence,
      onProgress: options.onProgress,
      provider: (unit) => {
        if (options.stageProvider) return options.stageProvider(unit)
        if (provider) return provider
        const fixture = mockProvider(
          target,
          undefined,
          undefined,
          unit,
          action.simulateFailure && (unit === 'lab' || unit === 'body-and-lab')
            ? '{"observations":[,]}'
            : undefined,
          Boolean(settings.knowledge) && !action.compact,
        )
        if (!settings.knowledge) return fixture
        const config =
          unit === 'body-and-lab'
            ? settings
            : (settings.stages?.[unit] ?? settings)
        return mockStreamingProvider(
          fixture,
          config.model,
          config.thinking,
          unit,
        )
      },
    }).then(() => undefined)
  return generateDraft({
    root,
    persistence,
    target,
    limits,
    signal: options.signal,
    onProgress: options.onProgress,
    newRevision: true,
    model: (prior) =>
      provider ??
      mockProvider(
        target,
        prior,
        action.kind === 'regenerate' ? action.blockId : undefined,
      ),
    ...(action.kind === 'regenerate' && {
      blockId: action.blockId,
      revision: action.revision,
    }),
  }).then(() => undefined)
}
