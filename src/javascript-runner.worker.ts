import variant from '@jitl/quickjs-wasmfile-release-sync'
import { newQuickJSWASMModuleFromVariant, Scope } from 'quickjs-emscripten-core'
import {
  javascriptExecutionLimit,
  javascriptLineLimit,
  javascriptOutputLimit,
  javascriptSourceLimit,
  type RunnerMessage,
  type RunResult,
} from './javascript-runner-protocol'

// This code runs inside QuickJS. Capture the intrinsics before learner code
// can redefine them, and send only bounded strings across the WASM bridge.
const createConsole = `(emit) => {
  const stringify = JSON.stringify
  const toString = String
  const slice = Function.prototype.call.bind(String.prototype.slice)
  const limit = ${javascriptLineLimit}
  const bounded = (text) => text.length > limit ? slice(text, 0, limit - 1) + '…' : text
  const describe = (value) => {
    if (typeof value === 'function') return '[Function]'
    if (value !== null && typeof value === 'object') {
      try { return bounded(stringify(value) ?? '[Object]') }
      catch { return '[Object]' }
    }
    return bounded(toString(value))
  }
  const write = (level) => (...args) => {
    let text = ''
    for (let i = 0; i < args.length && text.length <= limit; i++) {
      text += (i ? ' ' : '') + describe(args[i])
    }
    emit(level, bounded(text))
  }
  globalThis.console = { log: write('log'), warn: write('warn'), error: write('error') }
  return (error) => {
    try {
      const name = error?.name
      const message = error?.message
      if (typeof name === 'string' && typeof message === 'string')
        return bounded(bounded(name) + ': ' + bounded(message))
    } catch {}
    return describe(error)
  }
}`

function send(message: RunnerMessage) {
  self.postMessage(message)
}

async function initialize() {
  const engine = await newQuickJSWASMModuleFromVariant(variant)
  self.addEventListener(
    'message',
    ({ data }: MessageEvent<unknown>) => {
      let result: RunResult = { status: 'unavailable' }
      if (typeof data === 'string' && data.length <= javascriptSourceLimit) {
        try {
          result = Scope.withScope<RunResult>((scope) => {
            const runtime = scope.manage(engine.newRuntime())
            runtime.setMemoryLimit(16 * 1024 * 1024)
            runtime.setMaxStackSize(32 * 1024)
            const deadline = performance.now() + javascriptExecutionLimit
            const expired = () => performance.now() >= deadline
            runtime.setInterruptHandler(expired)
            const context = scope.manage(runtime.newContext())
            let count = 0
            const emit = scope.manage(
              context.newFunction('emit', (level, text) => {
                const kind = context.getString(level)
                if (kind !== 'log' && kind !== 'warn' && kind !== 'error')
                  return
                if (count < javascriptOutputLimit) {
                  send({
                    type: 'output',
                    entry: { level: kind, text: context.getString(text) },
                  })
                } else if (count === javascriptOutputLimit) {
                  send({ type: 'truncated' })
                }
                count = Math.min(count + 1, javascriptOutputLimit + 1)
              }),
            )
            const setup = scope.manage(
              context.unwrapResult(context.evalCode(createConsole)),
            )
            const formatError = scope.manage(
              context.unwrapResult(
                context.callFunction(setup, context.undefined, emit),
              ),
            )
            const executed = scope.manage(
              context.evalCode(data, 'experiment.js', {
                type: 'global',
                strict: true,
              }),
            )
            if (expired()) return { status: 'timed-out' }
            if (!executed.error) return { status: 'completed' }
            const formatted = scope.manage(
              context.callFunction(
                formatError,
                context.undefined,
                executed.error,
              ),
            )
            if (expired()) return { status: 'timed-out' }
            return {
              status: 'failed',
              detail: formatted.error
                ? '执行异常。'
                : context.getString(formatted.value),
            }
          })
        } catch {
          // Host or engine initialization failures never fall back to native eval.
        }
      }
      send({ type: 'result', result })
    },
    { once: true },
  )
  send({ type: 'ready' })
}

void initialize().catch(() =>
  send({ type: 'result', result: { status: 'unavailable' } }),
)
