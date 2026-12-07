import { afterEach, expect, test, vi } from 'vitest'
import { startJavaScript } from '../src/javascript-runner'
import {
  javascriptExecutionLimit,
  javascriptSourceLimit,
  javascriptTestSuiteLimit,
  type RunnerMessage,
} from '../src/javascript-runner-protocol'

class TestWorker {
  static latest: TestWorker
  onmessage?: (event: { data: RunnerMessage }) => void
  postMessage = vi.fn()
  terminate = vi.fn()

  constructor() {
    TestWorker.latest = this
  }

  send(data: RunnerMessage) {
    this.onmessage?.({ data })
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('starts only when ready, preserves delivered output, and stops exactly once', async () => {
  vi.stubGlobal('Worker', TestWorker)
  const output = vi.fn()
  const truncated = vi.fn()
  const run = startJavaScript('console.log(1)', output, truncated)
  const worker = TestWorker.latest
  expect(worker.postMessage).not.toHaveBeenCalled()
  worker.send({ type: 'ready' })
  worker.send({ type: 'ready' })
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith('console.log(1)')
  worker.send({ type: 'output', entry: { level: 'log', text: '1' } })
  run.stop()
  worker.send({ type: 'truncated' })
  worker.send({ type: 'result', result: { status: 'completed' } })
  expect(await run.result).toEqual({ status: 'stopped' })
  expect(output).toHaveBeenCalledExactlyOnceWith({ level: 'log', text: '1' })
  expect(truncated).not.toHaveBeenCalled()
  expect(worker.terminate).toHaveBeenCalledTimes(1)
})

test('enforces source length, startup deadline and hard execution watchdog', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('Worker', TestWorker)
  const run = (source: string) => startJavaScript(source, vi.fn(), vi.fn())
  expect(await run('x'.repeat(javascriptSourceLimit + 1)).result).toMatchObject(
    {
      status: 'failed',
    },
  )
  const startup = run('')
  await vi.advanceTimersByTimeAsync(10_000)
  expect(await startup.result).toEqual({ status: 'unavailable' })
  expect(TestWorker.latest.terminate).toHaveBeenCalledTimes(1)
  const execution = run('')
  TestWorker.latest.send({ type: 'ready' })
  await vi.advanceTimersByTimeAsync(javascriptExecutionLimit + 250)
  expect(await execution.result).toEqual({ status: 'timed-out' })
  expect(TestWorker.latest.terminate).toHaveBeenCalledTimes(1)
})

test('uses a suite watchdog and preserves completed cases when a test run is stopped', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('Worker', TestWorker)
  const plan = {
    schemaVersion: 1 as const,
    entry: 'solve',
    tests: [],
  }
  const onCase = vi.fn()
  const run = startJavaScript(
    { source: 'function solve() {}', plan },
    vi.fn(),
    vi.fn(),
    onCase,
  )
  const worker = TestWorker.latest
  worker.send({ type: 'ready' })
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({
    source: 'function solve() {}',
    plan,
  })
  worker.send({ type: 'case', result: { id: 'done', status: 'passed' } })
  await vi.advanceTimersByTimeAsync(javascriptExecutionLimit + 250)
  expect(worker.terminate).not.toHaveBeenCalled()
  run.stop()
  expect(await run.result).toEqual({ status: 'stopped' })
  worker.send({ type: 'case', result: { id: 'ignored', status: 'passed' } })
  expect(onCase).toHaveBeenCalledExactlyOnceWith({
    id: 'done',
    status: 'passed',
  })

  const timeout = startJavaScript(
    { source: '', plan },
    vi.fn(),
    vi.fn(),
    onCase,
  )
  TestWorker.latest.send({ type: 'ready' })
  await vi.advanceTimersByTimeAsync(javascriptTestSuiteLimit + 250)
  expect(await timeout.result).toEqual({ status: 'timed-out' })
})
