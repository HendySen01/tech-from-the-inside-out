import { privateHeaders } from '../auth/request.ts'
import type { StreamProgress } from './responses-stream.ts'

export type StudioUpdate =
  | { type: 'accepted' }
  | { type: 'progress'; unit?: string; progress: StreamProgress }
  | { type: 'retrieval'; hits: number; misses: number; warnings: string[] }
  | { type: 'saved' }
  | { type: 'error'; error: string }

export function studioStream(
  request: Request,
  controller: AbortController,
  run: (
    send: (update: StudioUpdate) => void,
    signal: AbortSignal,
  ) => Promise<void>,
) {
  const encoder = new TextEncoder()
  const signal = AbortSignal.any([request.signal, controller.signal])
  let closed = false
  return new Response(
    new ReadableStream({
      start(stream) {
        const send = (update: StudioUpdate) => {
          if (!closed)
            stream.enqueue(encoder.encode(JSON.stringify(update) + '\n'))
        }
        send({ type: 'accepted' })
        void run(send, signal)
          .catch(() => {
            send({ type: 'error', error: '工作台任务中断，请查看生成记录。' })
          })
          .finally(() => {
            if (!closed) stream.close()
          })
      },
      cancel() {
        closed = true
        controller.abort()
      },
    }),
    {
      headers: {
        ...Object.fromEntries(new Headers(privateHeaders)),
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'X-Accel-Buffering': 'no',
      },
    },
  )
}
