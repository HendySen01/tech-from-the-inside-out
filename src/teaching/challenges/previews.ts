import {
  codingChallengeSchema,
  type CodingTestPlan,
} from '../../../shared/teaching/coding-challenge.ts'

type Case = CodingTestPlan['tests'][number]
type Step = Case['steps'][number]
const equal = (value: string | number) => ({ compare: 'equal' as const, value })

const counterCall = (initial: number, save: string): Step => ({
  kind: 'call',
  target: 'entry',
  args: [{ value: initial }],
  save,
})
const next = (slot: string, value: number): Step => ({
  kind: 'call',
  target: { slot },
  args: [],
  expected: equal(value),
})
const reader = (order: number[], size = 3): Step[] => [
  { kind: 'call', target: 'entry', args: [{ value: size }], save: 'readers' },
  {
    kind: 'inspect',
    target: { slot: 'readers', path: ['length'] },
    expected: equal(size),
  },
  ...order.map((index): Step => ({
    kind: 'call',
    target: { slot: 'readers', path: [index] },
    args: [],
    expected: equal(index),
  })),
]

export const codingChallengePreviews = [
  {
    id: 'nested-copy',
    module: 'Module 1',
    title: '修复浅拷贝的共享状态',
    mode: 'repair',
    objective: '判断展开运算复制了哪一层，并在更新嵌套属性时保留源对象。',
    task: '修复 renameProfile(user, name)。返回一份用户对象，将 profile.name 改为 name。保留其他字段和 profile 的其他属性，原 user 不应改变。',
    starter: `function renameProfile(user, name) {
  const updated = { ...user }
  updated.profile.name = name
  return updated
}`,
    plan: {
      schemaVersion: 1,
      entry: 'renameProfile',
      tests: [
        {
          id: 'retains-fields',
          title: '改名并保留其他字段',
          category: 'normal',
          inputs: { user: { id: 7, profile: { name: 'Ada', visits: 2 } } },
          steps: [
            {
              kind: 'call',
              target: 'entry',
              args: [{ slot: 'user' }, { value: 'Lin' }],
              expected: {
                compare: 'equal',
                value: { id: 7, profile: { name: 'Lin', visits: 2 } },
              },
            },
          ],
        },
        {
          id: 'keeps-original',
          title: '原 profile 的名字保留',
          category: 'pitfall',
          inputs: { user: { profile: { name: 'Ada' } } },
          steps: [
            {
              kind: 'call',
              target: 'entry',
              args: [{ slot: 'user' }, { value: 'Lin' }],
              save: 'updated',
            },
            {
              kind: 'inspect',
              target: { slot: 'user', path: ['profile', 'name'] },
              expected: equal('Ada'),
            },
            {
              kind: 'inspect',
              target: { slot: 'updated', path: ['profile', 'name'] },
              expected: equal('Lin'),
            },
          ],
        },
        {
          id: 'empty-name',
          title: '接受空字符串',
          category: 'boundary',
          inputs: { user: { profile: { name: 'Ada' } } },
          steps: [
            {
              kind: 'call',
              target: 'entry',
              args: [{ slot: 'user' }, { value: '' }],
              save: 'updated',
            },
            {
              kind: 'inspect',
              target: { slot: 'updated', path: ['profile', 'name'] },
              expected: equal(''),
            },
            {
              kind: 'inspect',
              target: { slot: 'user', path: ['profile', 'name'] },
              expected: equal('Ada'),
            },
          ],
        },
      ],
    },
    hints: [
      '画出 user.profile 与 updated.profile 各自指向的对象，再沿着赋值的路径找出被改动的对象。',
      '沿 user → profile 这条更新路径分别复制两层，再把 name 写进新的 profile。',
    ],
    solution: {
      source: `function renameProfile(user, name) {
  return { ...user, profile: { ...user.profile, name } }
}`,
      explanation:
        '两次展开分别复制用户对象和 profile。name 放在内层展开之后，覆盖的是新对象的字段。',
    },
    verification:
      '比较改名后的整份用户对象，再用同一个输入读取原 profile，检查改名操作是否泄漏到原对象。',
  },
  {
    id: 'isolated-counter',
    module: 'Module 2',
    title: '实现独立的闭包计数器',
    mode: 'implement',
    objective:
      '用工厂调用创建独立的词法环境，并让返回的函数跨调用更新同一个绑定。',
    task: '实现 createCounter(initial)。每次调用工厂返回一个新函数。调用它时先加 1，再返回更新后的值。每个计数器从各自的整数初值开始。',
    starter: `function createCounter(initial) {
  // 在这里创建并返回计数函数
  return () => initial + 1
}`,
    plan: {
      schemaVersion: 1,
      entry: 'createCounter',
      tests: [
        {
          id: 'repeated',
          title: '同一实例连续调用',
          category: 'normal',
          steps: [
            counterCall(4, 'a'),
            next('a', 5),
            next('a', 6),
            next('a', 7),
          ],
        },
        {
          id: 'interleaved',
          title: '两个实例交替调用',
          category: 'pitfall',
          steps: [
            counterCall(0, 'a'),
            counterCall(10, 'b'),
            next('a', 1),
            next('b', 11),
            next('a', 2),
          ],
        },
        {
          id: 'negative',
          title: '负数初值',
          category: 'boundary',
          steps: [counterCall(-2, 'a'), next('a', -1), next('a', 0)],
        },
        {
          id: 'zero',
          title: '零初值',
          category: 'boundary',
          steps: [counterCall(0, 'a'), next('a', 1)],
        },
        {
          id: 'three-instances',
          title: '三个实例各自累加',
          category: 'normal',
          steps: [
            counterCall(2, 'a'),
            counterCall(2, 'b'),
            counterCall(9, 'c'),
            next('b', 3),
            next('a', 3),
            next('c', 10),
            next('b', 4),
            next('a', 4),
          ],
        },
      ],
    },
    hints: [
      '连续调用失败时，检查上一次更新写入了哪个绑定。',
      '把可变绑定放在工厂函数内部，让返回的函数更新那个绑定。两个工厂调用会创建两份绑定。',
    ],
    solution: {
      source: `function createCounter(initial) {
  let count = initial
  return () => ++count
}`,
      explanation:
        '每次 createCounter 调用都创建新的 count。返回的函数捕获那次调用的绑定。',
    },
    verification:
      '保存多个工厂返回的函数，按给定顺序交替调用并比较每一步返回值。',
  },
  {
    id: 'loop-capture',
    module: 'Module 2',
    title: '修复循环中的闭包捕获',
    mode: 'repair',
    objective: '解释延迟调用为何读到共享的循环绑定，并为每轮建立独立绑定。',
    task: '修复 makeReaders(size)。函数返回 size 个读取函数。位置 i 的函数在任意时刻调用都应返回 i。size 为 0 时返回空数组。',
    starter: `function makeReaders(size) {
  const readers = []
  for (var i = 0; i < size; i++) {
    readers.push(() => i)
  }
  return readers
}`,
    plan: {
      schemaVersion: 1,
      entry: 'makeReaders',
      tests: [
        {
          id: 'forward',
          title: '按位置依次调用',
          category: 'normal',
          steps: reader([0, 1, 2]),
        },
        {
          id: 'out-of-order',
          title: '倒序并重复调用',
          category: 'pitfall',
          steps: reader([3, 1, 0, 3, 2], 4),
        },
        {
          id: 'single',
          title: '只创建一个函数',
          category: 'boundary',
          steps: reader([0], 1),
        },
        {
          id: 'empty',
          title: '零个函数',
          category: 'boundary',
          steps: [
            {
              kind: 'call',
              target: 'entry',
              args: [{ value: 0 }],
              expected: { compare: 'equal', value: [] },
            },
          ],
        },
      ],
    },
    hints: [
      '调用读取函数时，循环已经结束。先写出此时 i 的值，再判断每个函数会查到哪个绑定。',
      'for 的块级循环变量可以为每轮提供独立的绑定。',
    ],
    solution: {
      source: `function makeReaders(size) {
  const readers = []
  for (let i = 0; i < size; i++) {
    readers.push(() => i)
  }
  return readers
}`,
      explanation:
        'let 声明的循环变量为每轮创建独立绑定，读取函数保留各自迭代时的 i。',
    },
    verification:
      '工厂返回后才调用读取函数，覆盖顺序、逆序、重复、单项和空数组。',
  },
].map((challenge) => codingChallengeSchema.parse(challenge))
