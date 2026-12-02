import { z } from 'zod'
import { counts, type Attempt } from './protocol.ts'

export const maxPromptBytes = 100_000
export const maxOutputBytes = 96_000
const deepSeekRequestOptions = {
  response_format: { type: 'json_object' },
  thinking: { type: 'disabled' },
  stream: false,
} as const
type Usage = z.infer<typeof counts>
type ModelOutput = { text: string; usage: Usage | null }
type Status = Exclude<Attempt['status'], 'succeeded'>

export type ModelResponse = {
  httpStatus: number
  model?: string
  finishReason?: string
  reasoningReturned?: boolean
  rawText?: string
}

export class ModelError extends Error {
  readonly status: Status
  readonly usage: Usage | null

  constructor(status: Status, usage: Usage | null = null) {
    super(status)
    this.status = status
    this.usage = usage
  }
}

export type ModelProvider = {
  name: 'mock' | 'deepseek'
  model: string
  requestOptions?: typeof deepSeekRequestOptions
  estimate(usage: Usage): number
  complete(request: {
    system: string
    user: string
    maxTokens: number
    signal: AbortSignal
    recordResponse?: (response: ModelResponse) => void
  }): Promise<ModelOutput>
}

const limits = z.object({
  COURSE_GENERATION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(120_000)
    .default(90_000),
  COURSE_GENERATION_MAX_OUTPUT_TOKENS: z.coerce
    .number()
    .int()
    .min(2000)
    .max(10_000)
    .default(6000),
  COURSE_GENERATION_RETRIES: z.coerce.number().int().min(0).max(2).default(1),
})
const deepSeekConfig = z.object({
  DEEPSEEK_API_KEY: z.string().regex(/^sk-[a-zA-Z0-9_-]{16,200}$/),
  DEEPSEEK_MODEL: z.literal('deepseek-flash').default('deepseek-flash'),
})

export function readLimits(env: NodeJS.ProcessEnv) {
  const result = limits.safeParse(env)
  if (!result.success)
    throw new Error('课程生成的超时、输出上限或重试次数配置无效。')
  return {
    timeout: result.data.COURSE_GENERATION_TIMEOUT_MS,
    maxTokens: result.data.COURSE_GENERATION_MAX_OUTPUT_TOKENS,
    retries: result.data.COURSE_GENERATION_RETRIES,
  }
}

const chatUsage = z.object({
  prompt_tokens: z.number().int().nonnegative(),
  completion_tokens: z.number().int().nonnegative(),
  prompt_cache_hit_tokens: z.number().int().nonnegative().optional(),
})
const chatChoice = z.object({
  finish_reason: z.string(),
  message: z.object({
    content: z.string().nullable(),
    reasoning_content: z.string().nullish(),
  }),
})
const chatEnvelope = z.object({
  model: z.string().optional(),
  choices: z.array(z.unknown()),
  usage: z.unknown().optional(),
})

async function cappedJson(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) throw new ModelError('invalid-output')
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxOutputBytes + 16_000) {
        await reader.cancel()
        throw new ModelError('oversized')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    throw new ModelError('invalid-output')
  }
}

export function deepSeekProvider(
  env: NodeJS.ProcessEnv,
  request = fetch,
): ModelProvider {
  const config = deepSeekConfig.safeParse(env)
  if (!config.success)
    throw new Error('请配置服务端 DEEPSEEK_API_KEY 和受支持的 DEEPSEEK_MODEL。')
  const { DEEPSEEK_API_KEY, DEEPSEEK_MODEL } = config.data
  return {
    name: 'deepseek',
    model: DEEPSEEK_MODEL,
    requestOptions: deepSeekRequestOptions,
    // USD peak rates per million tokens, from the official pricing table on 2026-12-02.
    estimate: ({ input, output, cachedInput = 0 }) =>
      ((input - cachedInput) * 0.3 + cachedInput * 0.006 + output * 1.2) /
      1_000_000,
    async complete({ system, user, maxTokens, signal, recordResponse }) {
      const response = await request(
        'https://api.deepseek.com/chat/completions',
        {
          method: 'POST',
          signal,
          redirect: 'error',
          headers: {
            Authorization: 'Bearer ' + DEEPSEEK_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: DEEPSEEK_MODEL,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
            ...deepSeekRequestOptions,
            max_tokens: maxTokens,
          }),
        },
      )
      const diagnostics: ModelResponse = { httpStatus: response.status }
      try {
        if (!response.ok) {
          await response.body?.cancel()
          throw new ModelError(
            response.status === 429
              ? 'rate-limit'
              : response.status >= 500
                ? 'upstream'
                : 'rejected',
          )
        }
        const envelope = chatEnvelope.safeParse(await cappedJson(response))
        if (!envelope.success) throw new ModelError('invalid-output')
        diagnostics.model = envelope.data.model
        const metering = chatUsage.safeParse(envelope.data.usage)
        const parsedUsage = metering.success
          ? counts.safeParse({
              input: metering.data.prompt_tokens,
              output: metering.data.completion_tokens,
              cachedInput: metering.data.prompt_cache_hit_tokens,
            })
          : undefined
        const usage = parsedUsage?.success ? parsedUsage.data : null
        const result = chatChoice.safeParse(envelope.data.choices[0])
        if (envelope.data.choices.length !== 1 || !result.success)
          throw new ModelError('invalid-output', usage)
        const { finish_reason, message } = result.data
        diagnostics.finishReason = finish_reason
        diagnostics.rawText = message.content ?? undefined
        diagnostics.reasoningReturned = Boolean(
          message.reasoning_content?.trim(),
        )
        if (finish_reason === 'length') throw new ModelError('truncated', usage)
        if (finish_reason === 'insufficient_system_resource')
          throw new ModelError('upstream', usage)
        if (finish_reason !== 'stop') throw new ModelError('rejected', usage)
        return { text: message.content ?? '', usage }
      } finally {
        recordResponse?.(diagnostics)
      }
    },
  }
}
