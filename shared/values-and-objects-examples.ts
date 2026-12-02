import type {
  Evaluation,
  Frame,
  ObjectState,
  Preset,
  StateEntry,
} from './simulation.ts'

function value(name: string, value: string): StateEntry {
  return { name, value }
}

function reference(name: string, target: string): StateEntry {
  return { name, target }
}

function object(id: string, ...properties: StateEntry[]): ObjectState {
  return { id, properties }
}

function graph(
  line: number,
  note: string,
  bindings: StateEntry[],
  objects: ObjectState[] = [],
  output?: string,
  evaluation?: Evaluation,
): Frame {
  return {
    line,
    note,
    state: { kind: 'graph', bindings, objects, evaluation },
    output,
  }
}

function evaluate(
  line: number,
  note: string,
  steps: Evaluation[],
  output?: string,
): Frame {
  return { line, note, state: { kind: 'evaluation', steps }, output }
}

const draftLabel = value('label', '"draft"')
const originalLabel = value('oldLabel', '"draft"')
const savedLabel = value('label', '"saved"')
const settings = reference('settings', 'A')
const shared = reference('shared', 'A')
const originalSettings = object('A', draftLabel)
const editedSettings = object('A', value('label', '"archived"'))

const view = reference('view', 'A')
const snapshot = reference('snapshot', 'D')
const next = reference('next', 'G')
const viewRoot = object('A', reference('meta', 'B'), reference('theme', 'C'))
const viewTheme = object('C', value('dark', 'true'))
const originalView = [viewRoot, object('B', value('count', '1')), viewTheme]
const snapshotObjects = [
  object('D', reference('meta', 'E'), reference('theme', 'F')),
  object('E', value('count', '1')),
  object('F', value('dark', 'true')),
]
const nextObjects = [
  object('G', reference('meta', 'H'), reference('theme', 'C')),
  object('H', value('count', '2')),
]
const changedView = [viewRoot, object('B', value('count', '3')), viewTheme]

const savedCart = reference('saved', 'A')
const draftCart = reference('draft', 'B')
const cartInput = value('input', '"02"')
const savedRoot = object('A', reference('item', 'C'))
const draftRoot = object('B', reference('item', 'C'))
const originalItem = object('C', value('quantity', '1'))
const editedItem = object('C', value('quantity', '2'))

function observe(
  line: number,
  note: string,
  values: Record<string, string>,
  output?: string,
): Frame {
  return {
    line,
    note,
    state: {
      kind: 'values',
      entries: Object.entries(values).map(([name, value]) => ({ name, value })),
    },
    output,
  }
}

export const valuesAndObjectsPresets = {
  'value-types': {
    title: '输入的类型标签',
    lines: [
      'const raw = "2"',
      'const empty = null',
      'const tags = []',
      'console.log(typeof raw, typeof empty, Array.isArray(tags))',
    ],
    frames: [
      observe(1, '引号中的 2 是 String 值。', { raw: '"2"（String）' }),
      observe(2, 'null 是 Null 类型的唯一值。', {
        raw: '"2"',
        empty: 'null（Null）',
      }),
      observe(3, '数组是对象，数组检测需要单独判断。', {
        tags: '[]（数组对象）',
      }),
      observe(
        4,
        'typeof null 返回 "object" 是历史行为。Array.isArray 识别出数组。',
        {
          'typeof raw': '"string"',
          'typeof empty': '"object"',
          'Array.isArray(tags)': 'true',
        },
        'string object true',
      ),
    ],
  },
  'primitive-object': {
    title: '文本替换与对象属性写入',
    lines: [
      'let label = "draft"',
      'const oldLabel = label',
      'const settings = { label }',
      'const shared = settings',
      'label = "saved"',
      'shared.label = "archived"',
      'console.log(oldLabel, label, settings.label)',
    ],
    frames: [
      graph(1, '把字符串 "draft" 赋给 label。', [draftLabel]),
      graph(2, '读取 label，把当时的字符串存到 oldLabel。', [
        draftLabel,
        originalLabel,
      ]),
      graph(
        3,
        '新建对象 A。它的 label 属性也拿到当时的字符串。',
        [draftLabel, originalLabel, settings],
        [originalSettings],
      ),
      graph(
        4,
        'settings 和 shared 都指向 A。',
        [draftLabel, originalLabel, settings, shared],
        [originalSettings],
      ),
      graph(
        5,
        '给变量 label 换一个值。看 oldLabel 和 A.label 有没有变化。',
        [savedLabel, originalLabel, settings, shared],
        [originalSettings],
      ),
      graph(
        6,
        '沿 shared 找到 A，再给 A 的 label 属性换一个值。',
        [savedLabel, originalLabel, settings, shared],
        [editedSettings],
      ),
      graph(
        7,
        'settings 也指向 A，所以最后读到的是 "archived"。',
        [savedLabel, originalLabel, settings, shared],
        [editedSettings],
        'draft saved archived',
      ),
    ],
  },
  conversion: {
    title: '把数量输入转换成数字',
    lines: [
      'const raw = "02"',
      'const joined = raw + 1',
      'const count = Number(raw)',
      'const accepted = count === 2',
      'console.log(joined, accepted, raw === count, raw == count)',
    ],
    frames: [
      evaluate(1, '引号内的 0 是字符串的一部分。', [
        {
          input: '"02"',
          operation: '把字符串赋给 raw',
          result: 'raw = "02"（String）',
        },
      ]),
      evaluate(2, '这里的加号把两段文本接了起来。', [
        {
          input: '"02"（String）+ 1（Number）',
          operation: '把 1 转成 "1"，再拼接',
          result: '"021"（String）',
        },
      ]),
      evaluate(3, 'raw 仍是原来的字符串。', [
        {
          input: '"02"（String）',
          operation: 'Number(raw) 按数字读取',
          result: '2（Number）',
        },
      ]),
      evaluate(4, '两边都是数字 2。', [
        {
          input: '2（Number）=== 2（Number）',
          operation: '直接比较同类型的值',
          result: 'true',
        },
      ]),
      evaluate(
        5,
        '这两种比较用的是同一对输入，求值规则不同。',
        [
          {
            input: '"02"（String）=== 2（Number）',
            operation: '不同类型，直接返回 false',
            result: 'false',
          },
          {
            input: '"02"（String）== 2（Number）',
            operation: '把 "02" 转成 2，再比较',
            result: 'true',
          },
        ],
        '021 true false true',
      ),
    ],
  },
  'deep-copy': {
    title: '独立快照与更新路径',
    lines: [
      'const view = { meta: { count: 1 }, theme: { dark: true } }',
      'const snapshot = structuredClone(view)',
      'const next = { ...view, meta: { ...view.meta, count: 2 } }',
      'view.meta.count = 3',
      'console.log(snapshot.meta.count, next.meta.count, next.theme === view.theme)',
    ],
    frames: [
      graph(
        1,
        '从 view 的对象 A 出发，meta 指向 B，theme 指向 C。',
        [view],
        originalView,
      ),
      graph(
        2,
        '比较 A 和 D：快照的两个属性都连到了新对象。',
        [view, snapshot],
        [...originalView, ...snapshotObjects],
      ),
      graph(
        3,
        '比较 A 和 G：meta 连到新对象 H，theme 仍连到 C。',
        [view, snapshot, next],
        [...originalView, ...snapshotObjects, ...nextObjects],
      ),
      graph(
        4,
        '对照三个 meta：这次故意把旧对象 B 的 count 改成 3，E 和 H 的值保持原样。',
        [view, snapshot, next],
        [...changedView, ...snapshotObjects, ...nextObjects],
      ),
      graph(
        5,
        '快照读 E，新视图读 H。两个视图的 theme 还是同一个 C。',
        [view, snapshot, next],
        [...changedView, ...snapshotObjects, ...nextObjects],
        '1 2 true',
      ),
    ],
  },
  'cart-review': {
    title: '草稿为什么改到了已保存的数量？',
    lines: [
      'const saved = { item: { quantity: 1 } }',
      'const draft = { ...saved }',
      'const input = "02"',
      'draft.item.quantity = Number(input)',
      'console.log(saved.item.quantity, draft.item.quantity)',
    ],
    frames: [
      graph(
        1,
        '已保存的购物车是 A，里面的商品是 C。',
        [savedCart],
        [savedRoot, originalItem],
      ),
      graph(
        2,
        '草稿获得新外层 B，商品仍指向 C。',
        [savedCart, draftCart],
        [savedRoot, draftRoot, originalItem],
      ),
      graph(
        3,
        '输入框给出字符串 "02"。预测下一行会把什么值写到哪里。',
        [savedCart, draftCart, cartInput],
        [savedRoot, draftRoot, originalItem],
      ),
      graph(
        4,
        '转换得到数字 2。沿 draft → B → item → C，改的是 C 的 quantity。',
        [savedCart, draftCart, cartInput],
        [savedRoot, draftRoot, editedItem],
        undefined,
        {
          input: '"02"（String）',
          operation: 'Number(input)',
          result: '2（Number）',
        },
      ),
      graph(
        5,
        '两条读取路线在 C 汇合，所以已保存数量也成了 2。',
        [savedCart, draftCart, cartInput],
        [savedRoot, draftRoot, editedItem],
        '2 2',
      ),
    ],
  },
} satisfies Record<string, Preset>
