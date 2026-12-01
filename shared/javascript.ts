export const javascript = {
  slug: 'javascript',
  title: 'JavaScript',
  description: '从值与对象出发，用受控实验理解 JavaScript 的运行机制。',
  version: 1,
  // Existing database identity. Formal module placement is teaching metadata.
  module: {
    slug: 'values-and-objects',
    title: 'Values & Objects · 值与对象',
    description: '解释输入、赋值、对象身份和更新路径。',
  },
  lessons: [
    {
      id: 'value-types',
      title: 'JavaScript 的值与类型',
      description: '为输入分类，解释 typeof 的边界。',
      durationMinutes: 20,
      prerequisites: [],
      stage: 'formal',
    },
    {
      id: 'values',
      title: '变量、绑定与赋值',
      description: '追踪右侧求值、绑定初始化与重新赋值。',
      durationMinutes: 20,
      prerequisites: ['value-types'],
      stage: 'formal',
    },
    {
      id: 'primitive-object',
      title: '原始值与对象值',
      description: '比较替换字符串与更新对象属性的结果。',
      durationMinutes: 20,
      prerequisites: ['values'],
      stage: 'formal',
    },
    {
      id: 'conversion',
      title: '类型转换与相等比较',
      description: '规范化输入，区分全等、宽松相等及 Object.is。',
      durationMinutes: 25,
      prerequisites: ['primitive-object'],
      stage: 'formal',
    },
    {
      id: 'references',
      title: '对象与引用',
      description: '画出共享对象，区分属性写入和重新绑定。',
      durationMinutes: 23,
      prerequisites: ['conversion'],
      stage: 'formal',
    },
    {
      id: 'copies',
      title: '浅拷贝与嵌套对象',
      description: '判断展开语法在哪一层创建了新对象。',
      durationMinutes: 22,
      prerequisites: ['references'],
      stage: 'formal',
    },
    {
      id: 'deep-copy',
      title: '深拷贝与不可变更新',
      description: '按使用目的选择快照或复制修改路径。',
      durationMinutes: 27,
      prerequisites: ['copies'],
      stage: 'formal',
    },
    {
      id: 'check',
      title: '模块综合复习',
      description: '诊断购物车草稿的输入错误和共享写入。',
      durationMinutes: 30,
      prerequisites: ['deep-copy'],
      stage: 'formal',
    },
    {
      id: 'scope',
      title: '词法作用域',
      description: 'Module 2 预习。逐层查找变量，观察同名遮蔽。',
      durationMinutes: 10,
      prerequisites: ['values'],
      stage: 'preview',
    },
    {
      id: 'call-stack',
      title: '函数调用栈',
      description: 'Module 3 预习。跟踪函数调用、返回值与恢复。',
      durationMinutes: 9,
      prerequisites: ['scope'],
      stage: 'preview',
    },
  ],
} as const

type JavaScriptLesson = (typeof javascript.lessons)[number]
export const formalLessons = javascript.lessons.filter(
  (lesson): lesson is Extract<JavaScriptLesson, { stage: 'formal' }> =>
    lesson.stage === 'formal',
)

// Persisted positions from Phase 03B followed by append-only additions.
export const javascriptStorageOrder = [
  'values',
  'references',
  'copies',
  'check',
  'call-stack',
  'scope',
  'value-types',
  'primitive-object',
  'conversion',
  'deep-copy',
] as const satisfies readonly (typeof javascript.lessons)[number]['id'][]
