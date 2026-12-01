import type { Frame, Preset } from './simulation.ts'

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
      observe(1, 'label 绑定到字符串 "draft"。', { label: '"draft"' }),
      observe(2, 'oldLabel 得到字符串值。', {
        label: '"draft"',
        oldLabel: '"draft"',
      }),
      observe(3, '创建对象 A，label 属性取声明时的字符串值。', {
        settings: '对象 A',
        'A.label': '"draft"',
      }),
      observe(4, 'settings 与 shared 都取得 A 这个对象值。', {
        settings: '对象 A',
        shared: '对象 A',
      }),
      observe(5, '只改 label 的绑定，oldLabel 和 A.label 仍保存 "draft"。', {
        label: '"saved"',
        oldLabel: '"draft"',
        'A.label': '"draft"',
      }),
      observe(6, '沿 shared 找到 A，给它的属性写入新字符串。', {
        shared: '对象 A',
        'A.label': '"archived"',
        label: '"saved"',
      }),
      observe(
        7,
        '最后一个值经 settings 访问同一个 A。',
        {
          oldLabel: '"draft"',
          label: '"saved"',
          'settings.label': '"archived"',
        },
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
      observe(1, '表单传来字符串 "02"，前导零是字符串的一部分。', {
        raw: '"02"',
      }),
      observe(2, '加号在这里走字符串拼接，数字 1 转为字符串。', {
        joined: '"021"',
      }),
      observe(3, 'Number 将字符串解析为数字 2，原绑定仍持有字符串。', {
        raw: '"02"',
        count: '2',
      }),
      observe(4, '两侧都是数字 2，全等成立。', { accepted: 'true' }),
      observe(
        5,
        'String 和 Number 不全等。宽松相等在这个组合中将字符串转换成数字。',
        { 'raw === count': 'false', 'raw == count': 'true' },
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
      observe(1, '当前视图的 meta 和 theme 都是独立对象。', {
        'view.meta.count': '1',
        'view.theme.dark': 'true',
      }),
      observe(2, '结构化克隆这份普通数据，快照的两个子对象都独立。', {
        'snapshot.meta === view.meta': 'false',
        'snapshot.theme === view.theme': 'false',
      }),
      observe(3, '新视图把根和 meta 换成新对象，未修改的 theme 继续共享。', {
        'next.meta.count': '2',
        'next.meta === view.meta': 'false',
        'next.theme === view.theme': 'true',
      }),
      observe(
        4,
        '用原对象写入探针检查隔离。两个独立的 meta 都不受这次写入影响。',
        {
          'view.meta.count': '3',
          'snapshot.meta.count': '1',
          'next.meta.count': '2',
        },
      ),
      observe(
        5,
        '独立快照与选定路径都隔离了数量。主题身份对比仍为 true。',
        {
          'snapshot.meta.count': '1',
          'next.meta.count': '2',
          'next.theme === view.theme': 'true',
        },
        '1 2 true',
      ),
    ],
  },
  'cart-review': {
    title: '购物车草稿污染已提交数据',
    lines: [
      'const saved = { item: { quantity: 1 } }',
      'const draft = { ...saved }',
      'const input = "02"',
      'draft.item.quantity = Number(input)',
      'console.log(saved.item.quantity, draft.item.quantity)',
    ],
    frames: [
      observe(1, '已提交购物车持有商品对象 A。', {
        'saved.item': '对象 A',
        'A.quantity': '1',
      }),
      observe(2, '展开创建了新的购物车根对象，item 仍指向 A。', {
        'draft === saved': 'false',
        'draft.item === saved.item': 'true',
      }),
      observe(3, '表单里的输入是字符串。', { input: '"02"' }),
      observe(4, 'Number 把 "02" 换算为数字 2。属性写入落在共享的 A。', {
        'A.quantity': '2',
        'draft.item': '对象 A',
      }),
      observe(
        5,
        '两个根对象读同一个商品对象，已提交的数量也变了。',
        { 'saved.item.quantity': '2', 'draft.item.quantity': '2' },
        '2 2',
      ),
    ],
  },
} satisfies Record<string, Preset>
