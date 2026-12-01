import type { Preset } from './simulation.ts'

const script = { name: '脚本' }
const total = { name: 'total(3)', bindings: [{ name: 'n', value: 3 }] }
const double = { name: 'double(3)', bindings: [{ name: 'n', value: 3 }] }

export const callStack: Preset = {
  title: '函数调用与返回',
  lines: [
    'function double(n) {',
    '  return n * 2',
    '}',
    'function total(n) {',
    '  return double(n) + 1',
    '}',
    'console.log(total(3))',
  ],
  frames: [
    {
      line: 7,
      note: '函数声明就绪。脚本先计算 console.log 的参数 total(3)。',
      state: { kind: 'stack', frames: [script] },
    },
    {
      line: 5,
      note: '进入 total，建立参数 n = 3，开始求值 double(n) + 1。',
      state: { kind: 'stack', frames: [total, script] },
    },
    {
      line: 2,
      note: '进入 double。栈顶的 n 也是 3，total 暂停在调用处。',
      state: { kind: 'stack', frames: [double, total, script] },
    },
    {
      line: 5,
      note: 'double 返回 6 并出栈。total 从原来的调用点继续，计算 6 + 1。',
      state: { kind: 'stack', frames: [total, script] },
    },
    {
      line: 7,
      note: 'total 返回 7 并出栈。脚本将 7 传给 console.log，打印结果。',
      state: { kind: 'stack', frames: [script] },
      output: '7',
    },
  ],
}

const topLevel = { name: '脚本作用域', bindings: [{ name: 'rate', value: 2 }] }
const outer = { name: '外层块', bindings: [{ name: 'rate', value: 3 }] }
const inner = { name: '内层块', bindings: [{ name: 'total', value: 4 }] }
const scopes = [inner, outer, topLevel]

export const lexicalScope: Preset = {
  title: '逐层查找变量',
  lines: [
    'const rate = 2',
    '{',
    '  const rate = 3',
    '  {',
    '    const total = 4',
    '    console.log(total * rate)',
    '  }',
    '}',
  ],
  frames: [
    {
      line: 1,
      note: '脚本声明 rate = 2。',
      state: { kind: 'scope', scopes: [topLevel] },
    },
    {
      line: 3,
      note: '外层块声明自己的 rate = 3，脚本中的 rate 仍为 2。',
      state: { kind: 'scope', scopes: [outer, topLevel] },
    },
    {
      line: 5,
      note: '内层块声明 total = 4。查找从表达式所在的内层块开始。',
      state: { kind: 'scope', scopes },
    },
    {
      line: 6,
      note: '首先在内层块找到 total = 4。',
      state: {
        kind: 'scope',
        scopes,
        lookup: { name: 'total', index: 0, found: true },
      },
    },
    {
      line: 6,
      note: '查找 rate，从内层块开始。这里没有这个绑定，继续向外找。',
      state: {
        kind: 'scope',
        scopes,
        lookup: { name: 'rate', index: 0, found: false },
      },
    },
    {
      line: 6,
      note: '在外层块找到 rate = 3，查找停止。计算 4 × 3 后打印结果。',
      state: {
        kind: 'scope',
        scopes,
        lookup: { name: 'rate', index: 1, found: true },
      },
      output: '12',
    },
  ],
}
