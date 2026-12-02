import { z } from 'zod'

export type StreamProgress = {
  phase: 'connected' | 'reasoning' | 'text' | 'tool' | 'terminal'
  firstResponseMs?: number
  firstContentMs?: number
  lastDataAt?: string
  requestId?: string
  responseId?: string
  delta?: string
  outputLength: number
}

export class StreamInterruption extends Error {}

const eventSchema = z.object({
  type: z.string().optional(),
  delta: z.string().optional(),
  response: z.looseObject({ id: z.string().optional() }).optional(),
})
const terminal = new Set([
  'response.completed',
  'response.incomplete',
  'response.failed',
])

export async function readResponsesStream(
  response: Response,
  signal: AbortSignal,
  idleMs: number,
  received: () => void,
  event: (phase: StreamProgress['phase'], delta?: string, id?: string) => void,
) {
  if (
    !response.body ||
    !response.headers.get('content-type')?.includes('text/event-stream')
  )
    throw new StreamInterruption('unexpected-content-type')
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let pending = ''
  let data: string[] = []
  let dataLength = 0
  let eventName = ''
  const idle = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const resetIdle = () => {
    clearTimeout(timer)
    timer = setTimeout(
      () => idle.abort(new StreamInterruption('idle-timeout')),
      idleMs,
    )
  }
  const active = AbortSignal.any([signal, idle.signal])
  const cancel = () => void reader.cancel().catch(() => undefined)
  active.addEventListener('abort', cancel, { once: true })
  resetIdle()
  try {
    active.throwIfAborted()
    for (;;) {
      const { done, value } = await reader.read()
      active.throwIfAborted()
      if (done) throw new StreamInterruption('missing-terminal-event')
      if (!value.byteLength) continue
      resetIdle()
      received()
      pending += decoder.decode(value, { stream: true })
      let newline
      while ((newline = pending.search(/[\r\n]/)) >= 0) {
        if (pending[newline] === '\r' && newline === pending.length - 1) break
        const line = pending.slice(0, newline)
        const crlf = pending.slice(newline, newline + 2) === '\r\n'
        pending = pending.slice(newline + (crlf ? 2 : 1))
        if (!line && data.length) {
          const parsed = eventSchema.parse(JSON.parse(data.join('\n')))
          const type = parsed.type ?? eventName
          data = []
          dataLength = 0
          eventName = ''
          if (terminal.has(type)) {
            if (!parsed.response || parsed.response.status !== type.slice(9))
              throw new StreamInterruption('invalid-terminal-event')
            event('terminal', undefined, parsed.response.id)
            return parsed.response
          }
          if (type === 'response.output_text.delta') event('text', parsed.delta)
          else if (type.startsWith('response.reasoning')) event('reasoning')
          else if (
            /^response\.(web_search_call|tool_search_call|function_call|custom_tool_call)/.test(
              type,
            )
          )
            event('tool')
          else if (
            type === 'response.created' ||
            type === 'response.in_progress'
          )
            event('connected', undefined, parsed.response?.id)
        } else if (!line) {
          eventName = ''
        } else if (line.startsWith('event:')) {
          eventName = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          dataLength += line.length
          if (dataLength > 512_000)
            throw new StreamInterruption('frame-too-large')
          data.push(line.slice(5).replace(/^ /, ''))
        }
      }
      if (pending.length + dataLength > 512_000)
        throw new StreamInterruption('frame-too-large')
    }
  } finally {
    clearTimeout(timer)
    active.removeEventListener('abort', cancel)
    cancel()
    reader.releaseLock()
  }
}
