export type PresetId = 'alias' | 'copy' | 'primitive'
type Target = 'A' | 'B'

export type Frame = {
  note: string
  a: number | Target
  b: number | Target | null
  objects: { id: Target; count: number }[]
  output?: string
}

type Preset = {
  title: string
  lines: string[]
  frames: Frame[]
}

function objectPreset(copy: boolean): Preset {
  const b = copy ? 'B' : 'A'
  const original = [{ id: 'A', count: 1 }] satisfies Frame['objects']
  const bind: Frame = {
    note: copy
      ? '展开语法创建了独立的外层对象 B。'
      : '赋值后，a 和 b 指向同一个对象 A。',
    a: 'A',
    b,
    objects: copy ? [...original, { id: 'B', count: 1 }] : original,
  }
  const change: Frame = {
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

export const presets: Record<PresetId, Preset> = {
  alias: objectPreset(false),
  copy: objectPreset(true),
  primitive: {
    title: '原始值赋值',
    lines: ['let a = 1', 'let b = a', 'b = 2', 'console.log(a, b)'],
    frames: [
      { note: '将数字 1 赋给 a。', a: 1, b: null, objects: [] },
      { note: '读取 a 的值，将数字 1 赋给 b。', a: 1, b: 1, objects: [] },
      { note: '重新给 b 赋值，a 仍然是 1。', a: 1, b: 2, objects: [] },
      { note: '读取两个变量的值。', a: 1, b: 2, objects: [], output: '1 2' },
    ],
  },
}

export function presetSource(id: PresetId): string {
  return presets[id].lines.join('\n')
}
