import variant from '@jitl/quickjs-wasmfile-release-sync'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import { codingTestPlanSchema } from '../shared/teaching/coding-challenge'
import { runCodingTests } from './coding-test-engine'
import { createExecution } from './javascript-execution'
import {
  javascriptSourceLimit,
  type RunnerMessage,
  type RunResult,
} from './javascript-runner-protocol'

function send(message: RunnerMessage) {
  self.postMessage(message)
}

async function initialize() {
  const engine = await newQuickJSWASMModuleFromVariant(variant)
  self.addEventListener(
    'message',
    ({ data }: MessageEvent<unknown>) => {
      let result: RunResult = { status: 'unavailable' }
      try {
        const execute = createExecution(engine, send)
        if (typeof data === 'string' && data.length <= javascriptSourceLimit) {
          result = execute(({ context, expired, describeError }) => {
            using executed = context.evalCode(data, 'experiment.js', {
              type: 'global',
              strict: true,
            })
            if (expired()) return { status: 'timed-out' }
            if (!executed.error) return { status: 'completed' }
            const detail = describeError(executed.error)
            return expired()
              ? { status: 'timed-out' }
              : { status: 'failed', detail }
          })
        } else if (
          data &&
          typeof data === 'object' &&
          'source' in data &&
          'plan' in data &&
          typeof data.source === 'string' &&
          data.source.length <= javascriptSourceLimit
        ) {
          const plan = codingTestPlanSchema.safeParse(data.plan)
          result = plan.success
            ? runCodingTests(execute, data.source, plan.data, (result) =>
                send({ type: 'case', result }),
              )
            : { status: 'failed', detail: '练习测试协议无效。' }
        }
      } catch {
        // Host or engine failures never fall back to native eval.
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
