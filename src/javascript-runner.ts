import {
  javascriptExecutionLimit,
  javascriptSourceLimit,
  type ConsoleEntry,
  type RunnerMessage,
  type RunResult,
} from './javascript-runner-protocol'

export { javascriptSourceLimit }

export function startJavaScript(
  source: string,
  onOutput: (entry: ConsoleEntry) => void,
  onTruncated: () => void,
) {
  let stop = () => {}
  const result = new Promise<RunResult>((resolve) => {
    if (source.length > javascriptSourceLimit) {
      resolve({ status: 'failed', detail: '代码超过长度上限。' })
      return
    }
    let worker: Worker
    try {
      worker = new Worker(
        new URL('./javascript-runner.worker.ts', import.meta.url),
        {
          type: 'module',
        },
      )
    } catch {
      resolve({ status: 'unavailable' })
      return
    }
    let settled = false
    let ready = false
    let timer: ReturnType<typeof setTimeout>
    const finish = (result: RunResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      worker.terminate()
      resolve(result)
    }
    stop = () => finish({ status: 'stopped' })
    timer = setTimeout(() => finish({ status: 'unavailable' }), 10_000)
    const unavailable = () => finish({ status: 'unavailable' })
    worker.onerror = unavailable
    worker.onmessageerror = unavailable
    worker.onmessage = ({ data }: MessageEvent<RunnerMessage>) => {
      if (settled) return
      switch (data.type) {
        case 'ready':
          if (ready) return
          ready = true
          clearTimeout(timer)
          timer = setTimeout(
            () => finish({ status: 'timed-out' }),
            javascriptExecutionLimit + 250,
          )
          worker.postMessage(source)
          break
        case 'output':
          onOutput(data.entry)
          break
        case 'truncated':
          onTruncated()
          break
        case 'result':
          finish(data.result)
          break
      }
    }
  })
  return { result, stop }
}
