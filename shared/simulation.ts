import { callStack, lexicalScope } from './execution-examples.ts'
import { valuesAndObjectsPresets } from './values-and-objects-examples.ts'

export const presetIds = [
  'alias',
  'copy',
  'primitive',
  'nested',
  'nested-copy',
  'rebind',
  'call-stack',
  'lexical-scope',
  'value-types',
  'primitive-object',
  'conversion',
  'deep-copy',
  'cart-review',
] as const
export type PresetId = (typeof presetIds)[number]
type Target = 'A' | 'B' | 'C' | 'D'

export type MemoryFrame = {
  note: string
  a: number | Target
  b: number | Target | null
  objects: { id: Target; count?: number; meta?: Target }[]
  access?: { read?: ('a' | 'b')[]; write?: 'a' | 'b' }
  output?: string
}

type Bindings = { name: string; value: number }[]

export type StateEntry =
  { name: string; value: string } | { name: string; target: string }
export type ObjectState = { id: string; properties: StateEntry[] }
export type Evaluation = {
  input: string
  operation: string
  result: string
}

export type ExecutionState =
  | { kind: 'values'; entries: { name: string; value: string }[] }
  | {
      kind: 'graph'
      bindings: StateEntry[]
      objects: ObjectState[]
      evaluation?: Evaluation
    }
  | { kind: 'evaluation'; steps: Evaluation[] }
  | { kind: 'stack'; frames: { name: string; bindings?: Bindings }[] }
  | {
      kind: 'scope'
      scopes: { name: string; bindings: Bindings }[]
      lookup?: { name: string; index: number; found: boolean }
    }

type ExecutionFrame = {
  line: number
  note: string
  state: ExecutionState
  output?: string
}

export type Frame = MemoryFrame | ExecutionFrame

export type Preset = {
  title: string
  lines: string[]
  frames: Frame[]
}

function objectPreset(copy: boolean): Preset {
  const b = copy ? 'B' : 'A'
  const original = [{ id: 'A', count: 1 }] satisfies MemoryFrame['objects']
  const bind: MemoryFrame = {
    note: copy
      ? '展开语法创建了独立的外层对象 B。'
      : '赋值后，a 和 b 指向同一个对象 A。',
    a: 'A',
    b,
    objects: copy ? [...original, { id: 'B', count: 1 }] : original,
  }
  const change: MemoryFrame = {
    ...bind,
    note: copy
      ? '修改对象 B 的 count，对象 A 保留原值。'
      : '修改对象 A 的 count，两条引用都看到变化。',
    objects: bind.objects.map((object) => ({
      ...object,
      count: object.id === b ? 2 : object.count,
    })),
  }
  const countA = change.objects.find((object) => object.id === 'A')?.count
  const countB = change.objects.find((object) => object.id === b)?.count

  return {
    title: copy ? '浅拷贝' : '共享对象',
    lines: [
      'const a = { count: 1 }',
      copy ? 'const b = { ...a }' : 'const b = a',
      'b.count = 2',
      'console.log(a.count, b.count)',
    ],
    frames: [
      {
        note: '创建对象 A，并将 a 绑定到它。',
        a: 'A',
        b: null,
        objects: original,
      },
      bind,
      change,
      {
        ...change,
        note: '依次读取 a.count 和 b.count。',
        output: `${countA} ${countB}`,
      },
    ],
  }
}

function nestedPreset(copyMeta: boolean): Preset {
  const meta = copyMeta ? 'D' : 'C'
  const original: MemoryFrame = {
    note: 'a 指向对象 A。A 的 meta 属性指向对象 C。',
    a: 'A',
    b: null,
    objects: [
      { id: 'A', meta: 'C' },
      { id: 'C', count: 1 },
    ],
  }
  const bind: MemoryFrame = {
    ...original,
    note: copyMeta
      ? 'b 指向新的外层对象 B。复制 meta 后，B 的 meta 指向新对象 D。'
      : 'b 指向新的外层对象 B。A 和 B 的 meta 仍指向同一个对象 C。',
    b: 'B',
    objects: [
      ...original.objects,
      { id: 'B', meta },
      ...(copyMeta ? [{ id: 'D', count: 1 } as const] : []),
    ],
  }
  const change = {
    ...bind,
    note: `沿着 b → 对象 B → meta 找到对象 ${meta}，把它的 count 改为 2。`,
    objects: bind.objects.map((object) =>
      object.id === meta ? { ...object, count: 2 } : object,
    ),
  }
  return {
    title: copyMeta ? '复制修改路径' : '嵌套对象浅拷贝',
    lines: [
      'const a = { meta: { count: 1 } }',
      copyMeta
        ? 'const b = { ...a, meta: { ...a.meta } }'
        : 'const b = { ...a }',
      'b.meta.count = 2',
      'console.log(a.meta.count, b.meta.count)',
    ],
    frames: [
      original,
      bind,
      change,
      {
        ...change,
        note: '从 a 和 b 分别沿 meta 引用读取 count。',
        output: copyMeta ? '1 2' : '2 2',
      },
    ],
  }
}

const rebindStart: MemoryFrame = {
  note: '创建对象 A，a 指向 A。',
  a: 'A',
  b: null,
  objects: [{ id: 'A', count: 1 }],
}
const rebindChange: MemoryFrame = {
  ...rebindStart,
  note: '只把 b 的绑定改到新对象 B。对象 A 的 count 保持为 1。',
  b: 'B',
  objects: [...rebindStart.objects, { id: 'B', count: 2 }],
}

export const presets: Record<PresetId, Preset> = {
  alias: objectPreset(false),
  copy: objectPreset(true),
  primitive: {
    title: '原始值赋值',
    lines: ['let a = 1', 'let b = a', 'b = 2', 'console.log(a, b)'],
    frames: [
      { note: '将数字 1 赋给 a。', a: 1, b: null, objects: [] },
      {
        note: '先读 a，再用读到的值初始化 b。',
        a: 1,
        b: 1,
        objects: [],
        access: { read: ['a'], write: 'b' },
      },
      {
        note: '现在只给 b 赋新值，a 仍是 1。',
        a: 1,
        b: 2,
        objects: [],
        access: { write: 'b' },
      },
      {
        note: '分别读取 a 和 b。',
        a: 1,
        b: 2,
        objects: [],
        output: '1 2',
        access: { read: ['a', 'b'] },
      },
    ],
  },
  nested: nestedPreset(false),
  'nested-copy': nestedPreset(true),
  rebind: {
    title: '重新赋值',
    lines: [
      'const a = { count: 1 }',
      'let b = a',
      'b = { count: 2 }',
      'console.log(a.count, b.count)',
    ],
    frames: [
      rebindStart,
      { ...rebindStart, b: 'A', note: 'a 和 b 都指向对象 A。' },
      rebindChange,
      { ...rebindChange, note: 'a 从 A 读取，b 从 B 读取。', output: '1 2' },
    ],
  },
  'call-stack': callStack,
  'lexical-scope': lexicalScope,
  ...valuesAndObjectsPresets,
}

export function frameLine(frame: Frame, index: number) {
  return 'line' in frame ? frame.line : index + 1
}

export function presetSource(id: PresetId): string {
  return presets[id].lines.join('\n')
}
