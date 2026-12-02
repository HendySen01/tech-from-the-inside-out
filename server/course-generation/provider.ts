import { z } from 'zod'
import { counts, type Attempt } from './protocol.ts'
import { responsesOutputSchema } from './responses-schema.ts'
import {
  readResponsesStream,
  StreamInterruption,
  type StreamProgress,
} from './responses-stream.ts'

export const maxPromptBytes = 100_000
export const maxOutputBytes = 96_000
const deepSeekRequestOptions = {
  response_format: { type: 'json_object' },
  thinking: { type: 'disabled' },
  stream: false,
} as const
const responsesRequestOptions = {
  reasoning: { effort: 'none' },
  stream: false,
  text: { format: { type: 'json_schema', name: 'course_generation_output' } },
} as const
type Usage = z.infer<typeof counts>
type ModelOutput = { text: string; usage: Usage | null }
type Status = Exclude<Attempt['status'], 'succeeded'>

export type ModelResponse = {
  httpStatus?: number
  model?: string
  finishReason?: string
  reasoningReturned?: boolean
  rawText?: string
  textPartBytes?: number[]
  errorBody?: string
  envelope?: string
  firstResponseMs?: number
  firstContentMs?: number
  lastDataAt?: string
  requestId?: string
  responseId?: string
  interruption?: string
  outputLength?: number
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
  requestOptions?: Readonly<Record<string, unknown>>
  estimate(usage: Usage): number
  estimateCny?(usage: Usage): number | null
  complete(request: {
    system: string
    user: string
    maxTokens: number
    singleBlock?: boolean
    outputSchema?: Record<string, unknown>
    outputFormat?: 'text'
    signal: AbortSignal
    recordResponse?: (response: ModelResponse) => void
    onProgress?: (progress: StreamProgress) => void
  }): Promise<ModelOutput>
}

const limits = z.object({
  COURSE_GENERATION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(300_000)
    .default(300_000),
  COURSE_GENERATION_MAX_OUTPUT_TOKENS: z.coerce
    .number()
    .int()
    .min(2000)
    .max(10_000)
    .default(6000),
  COURSE_GENERATION_RETRIES: z.coerce.number().int().min(0).max(2).default(0),
})
const deepSeekConfig = z.object({
  DEEPSEEK_API_KEY: z.string().regex(/^sk-[a-zA-Z0-9_-]{16,200}$/),
  DEEPSEEK_MODEL: z
    .enum(['deepseek-flash', 'deepseek-v4-pro'])
    .default('deepseek-flash'),
  DEEPSEEK_THINKING: z.enum(['none', 'low', 'high', 'max']).default('none'),
  DEEPSEEK_OUTPUT_MODE: z
    .enum(['chat-json', 'responses-json-schema'])
    .default('chat-json'),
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
const responsesEnvelope = z.object({
  model: z.string(),
  status: z.string(),
  incomplete_details: z.object({ reason: z.string() }).nullish(),
  output: z.array(
    z.object({
      type: z.string(),
      role: z.string().optional(),
      content: z.unknown().optional(),
    }),
  ),
  usage: z.unknown().optional(),
})
const responsesUsage = z.object({
  input_tokens: z.number().int().nonnegative(),
  output_tokens: z.number().int().nonnegative(),
  input_tokens_details: z
    .object({ cached_tokens: z.number().int().nonnegative().nullish() })
    .nullish(),
  output_tokens_details: z
    .object({ reasoning_tokens: z.number().int().nonnegative().nullish() })
    .nullish(),
})
const responseText = z.array(
  z.object({ type: z.literal('output_text'), text: z.string() }),
)

function readResponsesContent(
  body: unknown,
  diagnostics: ModelResponse,
): ModelOutput {
  const response = responsesEnvelope.safeParse(body)
  if (!response.success) throw new ModelError('invalid-output')
  const { model, status, output, incomplete_details } = response.data
  const metering = responsesUsage.safeParse(response.data.usage)
  const parsedUsage = metering.success
    ? counts.safeParse({
        input: metering.data.input_tokens,
        output: metering.data.output_tokens,
        cachedInput:
          metering.data.input_tokens_details?.cached_tokens ?? undefined,
        reasoning:
          metering.data.output_tokens_details?.reasoning_tokens ?? undefined,
      })
    : undefined
  const usage = parsedUsage?.success ? parsedUsage.data : null
  diagnostics.model = model
  diagnostics.finishReason = incomplete_details?.reason ?? status
  diagnostics.reasoningReturned = output.some(
    ({ type }) => type === 'reasoning',
  )
  const messages = output.filter(({ type }) => type === 'message')
  const content = responseText.safeParse(messages[0]?.content)
  if (messages.length === 1 && content.success) {
    diagnostics.textPartBytes = content.data.map(({ text }) =>
      Buffer.byteLength(text),
    )
    diagnostics.rawText = content.data.map(({ text }) => text).join('')
  }
  if (
    status === 'incomplete' &&
    incomplete_details?.reason === 'max_output_tokens'
  )
    throw new ModelError('truncated', usage)
  if (status !== 'completed') throw new ModelError('rejected', usage)
  if (
    output.some(({ type }) => type !== 'message' && type !== 'reasoning') ||
    messages.length !== 1 ||
    messages[0].role !== 'assistant' ||
    !content.success
  )
    throw new ModelError('invalid-output', usage)
  return { text: diagnostics.rawText ?? '', usage }
}

async function cappedText(response: Response) {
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
  return Buffer.concat(chunks).toString('utf8')
}

export function readDeepSeekConfig(env: NodeJS.ProcessEnv) {
  const config = deepSeekConfig.safeParse(env)
  if (!config.success)
    throw new Error(
      '请配置服务端 DEEPSEEK_API_KEY、DEEPSEEK_MODEL 和 DEEPSEEK_OUTPUT_MODE。',
    )
  return config.data
}

export function deepSeekProvider(
  env: NodeJS.ProcessEnv,
  request = fetch,
  streaming?: { connectMs: number; idleMs: number },
): ModelProvider {
  const {
    DEEPSEEK_API_KEY,
    DEEPSEEK_MODEL,
    DEEPSEEK_OUTPUT_MODE,
    DEEPSEEK_THINKING,
  } = readDeepSeekConfig(env)
  const structured = DEEPSEEK_OUTPUT_MODE === 'responses-json-schema'
  const responsesOptions = {
    ...responsesRequestOptions,
    stream: Boolean(streaming),
    reasoning: { effort: DEEPSEEK_THINKING },
  }
  const chatOptions =
    DEEPSEEK_THINKING === 'none'
      ? deepSeekRequestOptions
      : {
          ...deepSeekRequestOptions,
          thinking: { type: 'enabled' },
          reasoning_effort: DEEPSEEK_THINKING,
        }
  const [miss, hit, completion] =
    DEEPSEEK_MODEL === 'deepseek-flash'
      ? [0.3, 0.006, 1.2]
      : [1.32, 0.044, 3.96]
  return {
    name: 'deepseek',
    model: DEEPSEEK_MODEL,
    requestOptions: structured ? responsesOptions : chatOptions,
    // USD peak rates per million tokens, from the official pricing table on 2026-12-02.
    estimate: ({ input, output, cachedInput = 0 }) =>
      ((input - cachedInput) * miss + cachedInput * hit + output * completion) /
      1_000_000,
    ...(streaming && {
      estimateCny: ({ input, output, cachedInput }: Usage) => {
        if (cachedInput === undefined) return null
        const [miss, hit, completion] =
          DEEPSEEK_MODEL === 'deepseek-flash' ? [2, 0.04, 8] : [9, 0.3, 27]
        return (
          ((input - cachedInput) * miss +
            cachedInput * hit +
            output * completion) /
          1_000_000
        )
      },
    }),
    async complete({
      system,
      user,
      maxTokens,
      singleBlock = false,
      outputSchema,
      outputFormat,
      signal,
      recordResponse,
      onProgress,
    }) {
      if (outputFormat === 'text' && !structured)
        throw new Error('正文文本需要 Responses API。')
      const body = structured
        ? {
            model: DEEPSEEK_MODEL,
            instructions: system,
            input: user,
            max_output_tokens: maxTokens,
            ...responsesOptions,
            text: {
              format:
                outputFormat === 'text'
                  ? { type: 'text' }
                  : {
                      ...responsesOptions.text.format,
                      schema: responsesOutputSchema(singleBlock, outputSchema),
                    },
            },
          }
        : {
            model: DEEPSEEK_MODEL,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
            ...chatOptions,
            max_tokens: maxTokens,
          }
      const started = performance.now()
      const connect =
        streaming && structured ? new AbortController() : undefined
      const timer =
        connect &&
        setTimeout(
          () => connect.abort(new StreamInterruption('connection-timeout')),
          streaming?.connectMs,
        )
      const upstreamSignal = connect
        ? AbortSignal.any([signal, connect.signal])
        : signal
      const response = await request(
        'https://api.deepseek.com' +
          (structured ? '/responses' : '/chat/completions'),
        {
          method: 'POST',
          signal: upstreamSignal,
          redirect: 'error',
          headers: {
            Authorization: 'Bearer ' + DEEPSEEK_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      )
        .catch((error: unknown) => {
          if (streaming)
            recordResponse?.({
              interruption: connect?.signal.aborted
                ? 'connection-timeout'
                : signal.aborted
                  ? 'aborted'
                  : 'connection-error',
            })
          if (connect?.signal.aborted) throw new ModelError('timeout')
          throw error
        })
        .finally(() => clearTimeout(timer))
      const diagnostics: ModelResponse = {
        httpStatus: response.status,
        requestId:
          response.headers.get('x-request-id') ??
          response.headers.get('x-ds-trace-id') ??
          undefined,
        firstResponseMs: Math.round(performance.now() - started),
      }
      const redact = (text: string) =>
        text.replaceAll(DEEPSEEK_API_KEY, '[redacted]')
      const archiveEnvelope = (body: string) => {
        const headers = Object.fromEntries(
          [...response.headers].map(([name, value]) => [
            name,
            /authorization|cookie|key|token|secret/i.test(name)
              ? '[redacted]'
              : redact(value),
          ]),
        )
        diagnostics.envelope = JSON.stringify({
          status: response.status,
          statusText: redact(response.statusText),
          headers,
          body: redact(body),
        })
      }
      try {
        if (streaming && structured && response.ok) {
          let partial = ''
          let released = 0
          let outputBytes = 0
          const progress = (
            phase: StreamProgress['phase'],
            delta?: string,
            responseId?: string,
          ) => {
            diagnostics.responseId = responseId ?? diagnostics.responseId
            if (phase === 'reasoning') diagnostics.reasoningReturned = true
            if (delta) {
              diagnostics.firstContentMs ??= Math.round(
                performance.now() - started,
              )
              outputBytes += Buffer.byteLength(delta)
              if (outputBytes > maxOutputBytes)
                throw new ModelError('oversized')
              partial += delta
            }
            // Keep a credential-sized suffix so a split token is redacted before delivery.
            const safe = redact(partial)
            const end =
              phase === 'terminal'
                ? safe.length
                : Math.max(0, safe.length - DEEPSEEK_API_KEY.length)
            const visible = safe.slice(released, end)
            released = Math.max(released, end)
            diagnostics.outputLength = partial.length
            onProgress?.({
              phase,
              delta: visible || undefined,
              outputLength: partial.length,
              firstResponseMs: diagnostics.firstResponseMs,
              firstContentMs: diagnostics.firstContentMs,
              lastDataAt: diagnostics.lastDataAt,
              requestId: diagnostics.requestId && redact(diagnostics.requestId),
              responseId:
                diagnostics.responseId && redact(diagnostics.responseId),
            })
          }
          progress('connected')
          let payload
          try {
            payload = await readResponsesStream(
              response,
              signal,
              streaming.idleMs,
              () => {
                diagnostics.lastDataAt = new Date().toISOString()
              },
              progress,
            )
          } catch (error) {
            diagnostics.interruption =
              error instanceof StreamInterruption
                ? error.message
                : signal.aborted
                  ? 'aborted'
                  : 'stream-error'
            if (
              error instanceof StreamInterruption &&
              error.message.endsWith('timeout')
            )
              throw new ModelError('timeout')
            if (error instanceof ModelError || signal.aborted) throw error
            throw new ModelError(
              error instanceof StreamInterruption
                ? 'network'
                : 'invalid-output',
            )
          } finally {
            if (partial) diagnostics.rawText = partial
          }
          const { output, ...metadata } = payload
          archiveEnvelope(
            JSON.stringify({
              ...metadata,
              output: Array.isArray(output)
                ? output.map((item) => ({ type: item?.type, role: item?.role }))
                : undefined,
            }),
          )
          const result = readResponsesContent(payload, diagnostics)
          if (partial && result.text !== partial)
            throw new ModelError('invalid-output', result.usage)
          return { ...result, text: redact(result.text) }
        }
        const text = response.body ? await cappedText(response) : ''
        archiveEnvelope(text)
        if (!response.ok) {
          if (response.body) diagnostics.errorBody = redact(text)
          throw new ModelError(
            response.status === 429
              ? 'rate-limit'
              : response.status >= 500
                ? 'upstream'
                : 'rejected',
          )
        }
        let payload: unknown
        try {
          payload = JSON.parse(text)
        } catch {
          diagnostics.errorBody = redact(text)
          throw new ModelError('invalid-output')
        }
        if (structured) {
          try {
            const result = readResponsesContent(payload, diagnostics)
            return { ...result, text: redact(result.text) }
          } catch (error) {
            if (error instanceof ModelError && error.status === 'rejected')
              diagnostics.errorBody = redact(text)
            throw error
          }
        }
        const envelope = chatEnvelope.safeParse(payload)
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
        return { text: redact(message.content ?? ''), usage }
      } finally {
        if (diagnostics.requestId)
          diagnostics.requestId = redact(diagnostics.requestId)
        if (diagnostics.responseId)
          diagnostics.responseId = redact(diagnostics.responseId)
        if (diagnostics.rawText !== undefined)
          diagnostics.rawText = redact(diagnostics.rawText)
        recordResponse?.(diagnostics)
      }
    },
  }
}
