import type { QuickJSHandle } from 'quickjs-emscripten-core'
import {
  codingSnapshotLimit,
  exceptionNames,
  type CodingData,
  type CodingExpected,
  type CodingTestPlan,
} from '../shared/teaching/coding-challenge'
import type { ExecuteJavaScript } from './javascript-execution'
import {
  javascriptTestSuiteLimit,
  type RunResult,
  type TestCaseResult,
} from './javascript-runner-protocol'

// Only the Worker owns these handles. Learner code receives inputs and console,
// and never receives expectations, the serializer or the result channel.
const toolsSource = `(() => {
  const { getOwnPropertyDescriptor: descriptor, getPrototypeOf, keys, hasOwn } = Object
  const ownKeys = Reflect.ownKeys
  const isArray = Array.isArray
  const objectPrototype = Object.prototype
  const arrayPrototype = Array.prototype
  const finite = Number.isFinite
  const stringify = JSON.stringify
  const defineProperty = Object.defineProperty
  const FixtureError = Error
  const names = ${JSON.stringify(exceptionNames)}
  const errors = names.map(name => globalThis[name].prototype)
  function read(value, key) {
    const field = descriptor(value, key)
    if (!field || !hasOwn(field, 'value')) throw '需要自有数据属性'
    return field.value
  }
  function errorType(error) {
    if (error === null || typeof error !== 'object') return ''
    let proto = getPrototypeOf(error)
    for (let depth = 0; proto && depth < 16; depth++, proto = getPrototypeOf(proto)) {
      for (let i = 0; i < errors.length; i++) {
        if (proto === errors[i]) return names[i]
      }
    }
    return ''
  }
  function snapshot(value) {
    if (value === undefined) return 'u'
    let budget = ${codingSnapshotLimit}
    function spend(amount) {
      budget -= amount
      if (budget < 0) throw null
    }
    function encode(item, depth) {
      if (depth > 8) throw null
      if (item === null || typeof item === 'boolean' || finite(item)) {
        const text = stringify(item)
        spend(text.length)
        return text
      }
      if (typeof item === 'string') {
        if (item.length > 512) throw null
        const text = stringify(item)
        spend(text.length)
        return text
      }
      if (typeof item !== 'object') throw null
      const proto = getPrototypeOf(item)
      let text
      if (isArray(item)) {
        if (proto !== arrayPrototype) throw null
        const length = read(item, 'length')
        if (length > 32 || ownKeys(item).length !== length + 1) throw null
        spend(2 + (length ? length - 1 : 0))
        text = '['
        for (let i = 0; i < length; i++) text += (i ? ',' : '') + encode(read(item, i), depth + 1)
        return text + ']'
      }
      if (proto !== objectPrototype && proto !== null) throw null
      const fields = keys(item)
      if (fields.length !== ownKeys(item).length || fields.length > 32) throw null
      spend(2 + fields.length + (fields.length ? fields.length - 1 : 0))
      text = '{'
      for (let i = 0; i < fields.length; i++) {
        const key = fields[i]
        if (key.length > 80) throw null
        const label = stringify(key)
        spend(label.length)
        text += (i ? ',' : '') + label + ':' + encode(read(item, key), depth + 1)
      }
      return text + '}'
    }
    try { return 'v' + encode(value, 0) }
    catch { return '?' }
  }
  function addThrowingFunction(target, property) {
    defineProperty(target, property, {
      __proto__: null,
      value: () => { throw new FixtureError('This test fixture must not be called') },
      writable: true, enumerable: true, configurable: true
    })
  }
  return [JSON.parse, read, snapshot, errorType, addThrowingFunction]
})()`

function expectedText(expected: CodingExpected) {
  switch (expected.compare) {
    case 'throws':
      return `抛出 ${expected.name}`
    case 'undefined':
      return 'undefined'
    case 'approximate':
      return `${expected.value} ± ${expected.tolerance}`
    case 'equal':
      return JSON.stringify(expected.value)
  }
}

function difference(
  expected: CodingData,
  actual: CodingData,
  path = '$',
): string | undefined {
  if (expected === actual) return
  if (
    expected === null ||
    actual === null ||
    typeof expected !== 'object' ||
    typeof actual !== 'object' ||
    Array.isArray(expected) !== Array.isArray(actual)
  )
    return `${path} 的类型或值不同。`
  if (
    Array.isArray(expected) &&
    Array.isArray(actual) &&
    expected.length !== actual.length
  )
    return `${path} 数组长度应为 ${expected.length}，实际为 ${actual.length}。`
  const a = actual as Record<string, CodingData>
  for (const [key, value] of Object.entries(expected)) {
    const field = `${path}[${JSON.stringify(key)}]`
    if (!Object.hasOwn(a, key)) return `缺少 ${field}。`
    const mismatch = difference(value, a[key]!, field)
    if (mismatch) return mismatch
  }
  const extra = Object.keys(a).find((key) => !Object.hasOwn(expected, key))
  if (extra !== undefined) return `多出 ${path}[${JSON.stringify(extra)}]。`
}

function compare(expected: CodingExpected, snapshot: string) {
  if (snapshot === '?') return '返回值包含不支持的结构或超出反馈大小。'
  if (expected.compare === 'undefined')
    return snapshot === 'u' ? undefined : '应返回 undefined。'
  if (expected.compare === 'throws') return `调用应抛出 ${expected.name}。`
  if (snapshot === 'u') return '调用实际返回 undefined。'
  const actual = JSON.parse(snapshot.slice(1)) as CodingData
  if (expected.compare === 'equal') return difference(expected.value, actual)
  return typeof actual === 'number' &&
    Math.abs(actual - expected.value) <= expected.tolerance
    ? undefined
    : '数值超出允许误差。'
}

export function runCodingTests(
  execute: ExecuteJavaScript,
  source: string,
  plan: CodingTestPlan,
  onCase: (result: TestCaseResult) => void,
  budget = javascriptTestSuiteLimit,
): RunResult {
  const started = performance.now()
  const deadline = started + budget
  const finish = (status: RunResult['status']): RunResult => ({
    status,
    elapsedMs: Math.round(performance.now() - started),
  })
  for (const [testIndex, test] of plan.tests.entries()) {
    if (performance.now() >= deadline) return finish('timed-out')
    const result = execute<TestCaseResult>(
      ({ scope, context, expired, describeError }) => {
        const timedOut = (): TestCaseResult => ({
          id: test.id,
          status: 'timed-out',
          detail: '此用例超出执行时间。',
        })
        const evalOptions = { type: 'global', strict: true } as const
        const tools = scope.manage(
          context.unwrapResult(context.evalCode(toolsSource)),
        )
        const [parse, read, snapshot, errorType, addThrowingFunction] = [
          0, 1, 2, 3, 4,
        ].map((i) => scope.manage(context.getProp(tools, i))) as [
          QuickJSHandle,
          QuickJSHandle,
          QuickJSHandle,
          QuickJSHandle,
          QuickJSHandle,
        ]
        const call = (fn: QuickJSHandle, ...args: QuickJSHandle[]) =>
          scope.manage(context.callFunction(fn, context.undefined, args))
        const input = (value: CodingData) => {
          using json = context.newString(JSON.stringify(value))
          return context.unwrapResult(call(parse, json))
        }
        const slots = new Map(
          Object.entries(test.inputs ?? {}).map(([key, value]) => [
            key,
            input(value),
          ]),
        )
        if (plan.schemaVersion === 2) {
          for (const fixture of plan.tests[testIndex]?.fixtures ?? []) {
            using property = context.newString(fixture.property)
            context.unwrapResult(
              call(addThrowingFunction, slots.get(fixture.slot)!, property),
            )
          }
        }
        const literals = new Map(
          test.steps.flatMap((step) =>
            step.kind === 'call'
              ? step.args.flatMap((arg) =>
                  'value' in arg ? [[arg, input(arg.value)] as const] : [],
                )
              : [],
          ),
        )
        const executed = scope.manage(
          context.evalCode(source, 'challenge.js', evalOptions),
        )
        const entry = executed.error
          ? executed
          : scope.manage(context.evalCode(plan.entry, 'entry.js', evalOptions))
        if (expired()) return timedOut()
        if (entry.error) {
          const detail = describeError(entry.error)
          // Syntax or top-level errors prevent any case from calling the entry.
          return expired()
            ? timedOut()
            : { id: test.id, status: 'error', detail }
        }
        if (context.typeof(entry.value) !== 'function')
          return {
            id: test.id,
            status: 'error',
            detail: `入口 ${plan.entry} 必须是函数。`,
          }

        function resolve(ref: {
          slot: string
          path?: (string | number)[]
        }):
          | { value: QuickJSHandle; error?: never }
          | { value?: never; error: QuickJSHandle } {
          let value = slots.get(ref.slot)!
          for (const key of ref.path ?? []) {
            using index = context.newString(String(key))
            const field = call(read, value, index)
            if (field.error) return field
            value = field.value
          }
          return { value, error: undefined }
        }

        for (const [index, step] of test.steps.entries()) {
          const failure = (
            status: 'error' | 'failed',
            detail: string,
            received?: string,
          ): TestCaseResult => ({
            id: test.id,
            status,
            step: index + 1,
            detail,
            received,
            expected: step.expected && expectedText(step.expected),
          })
          const target =
            step.target === 'entry'
              ? { value: entry.value, error: undefined }
              : resolve(step.target)
          if (expired()) return timedOut()
          if (target.error)
            return failure(
              'failed',
              '目标路径缺少自有数据属性。',
              '无法读取路径',
            )
          let outcome: ReturnType<typeof resolve> = target
          if (step.kind === 'call') {
            if (context.typeof(target.value) !== 'function')
              return failure(
                'failed',
                '目标值无法调用。',
                `类型 ${context.typeof(target.value)}`,
              )
            const args = step.args.map((arg) =>
              'value' in arg
                ? { value: literals.get(arg)!, error: undefined }
                : resolve(arg),
            )
            if (expired()) return timedOut()
            if (args.some((arg) => arg.error))
              return failure(
                'failed',
                '参数路径缺少自有数据属性。',
                '无法读取参数',
              )
            outcome = call(target.value, ...args.map((arg) => arg.value!))
          }
          if (expired()) return timedOut()
          if (outcome.error) {
            const typed = call(errorType, outcome.error)
            const name = typed.error ? '' : context.getString(typed.value)
            if (expired()) return timedOut()
            if (
              step.expected?.compare === 'throws' &&
              name === step.expected.name
            )
              continue
            const detail = describeError(outcome.error)
            if (expired()) return timedOut()
            return step.expected?.compare === 'throws'
              ? failure(
                  'failed',
                  '抛出的异常类型不同。',
                  name || '非标准异常类型',
                )
              : failure('error', detail, detail)
          }
          if (step.expected) {
            const encoded = call(snapshot, outcome.value)
            if (expired()) return timedOut()
            const actual = encoded.error
              ? '?'
              : context.getString(encoded.value)
            const mismatch = compare(step.expected, actual)
            if (mismatch) {
              const received =
                actual === '?'
                  ? '无法比较的返回值'
                  : actual === 'u'
                    ? 'undefined'
                    : actual.slice(1)
              return failure('failed', mismatch, received)
            }
          }
          if (step.kind === 'call' && step.save)
            slots.set(step.save, outcome.value)
        }
        return { id: test.id, status: 'passed' }
      },
      deadline,
    )
    onCase(result)
    if (result.status === 'timed-out' && performance.now() >= deadline)
      return finish('timed-out')
    if (result.status === 'error' && result.step === undefined)
      return { ...finish('failed'), detail: result.detail }
  }
  return finish('completed')
}
