import type { QuickJSWASMModule } from 'quickjs-emscripten-core'
import { Scope } from 'quickjs-emscripten-core'
import {
  javascriptExecutionLimit,
  javascriptLineLimit,
  javascriptOutputLimit,
  type RunnerMessage,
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

export function createExecution(
  engine: QuickJSWASMModule,
  send: (message: RunnerMessage) => void,
) {
  let count = 0
  return function execute<T>(
    use: (execution: {
      scope: Scope
      context: ReturnType<QuickJSWASMModule['newContext']>
      expired: () => boolean
      describeError: (
        error: import('quickjs-emscripten-core').QuickJSHandle,
      ) => string
    }) => T,
    suiteDeadline = Infinity,
  ): T {
    return Scope.withScope((scope) => {
      const runtime = scope.manage(engine.newRuntime())
      runtime.setMemoryLimit(16 * 1024 * 1024)
      runtime.setMaxStackSize(32 * 1024)
      const deadline = Math.min(
        suiteDeadline,
        performance.now() + javascriptExecutionLimit,
      )
      const expired = () => performance.now() >= deadline
      runtime.setInterruptHandler(expired)
      const context = scope.manage(runtime.newContext())
      const emit = scope.manage(
        context.newFunction('emit', (level, text) => {
          const kind = context.getString(level)
          if (kind !== 'log' && kind !== 'warn' && kind !== 'error') return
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
      return use({
        scope,
        context,
        expired,
        describeError(error) {
          using formatted = context.callFunction(
            formatError,
            context.undefined,
            error,
          )
          return formatted.error
            ? '执行异常。'
            : context.getString(formatted.value)
        },
      })
    })
  }
}

export type ExecuteJavaScript = ReturnType<typeof createExecution>
