export const javascript = {
  slug: 'javascript',
  title: 'JavaScript',
  description: '通过图解和受控实验理解 JavaScript 的值与对象。',
  version: 1,
  module: {
    slug: 'values-and-objects',
    title: '值与对象',
    description: '从变量绑定到对象身份，观察共享引用和浅拷贝。',
  },
  lessons: [
    {
      id: 'values',
      title: '值与绑定',
      description: '用两个数字变量观察赋值如何保留各自的值。',
      durationMinutes: 3,
      prerequisites: [],
    },
    {
      id: 'references',
      title: '对象与引用',
      description: '跟踪变量绑定，解释为什么修改 b.count 也会影响 a.count。',
      durationMinutes: 10,
      prerequisites: ['values'],
    },
    {
      id: 'copies',
      title: '浅拷贝与嵌套对象',
      description: '区分复制外层对象和复制它的全部嵌套数据。',
      durationMinutes: 8,
      prerequisites: ['references'],
    },
    {
      id: 'check',
      title: '检验心智模型',
      description: '预测引用变化后的输出，并用实验验证你的解释。',
      durationMinutes: 8,
      prerequisites: ['references', 'copies'],
    },
  ],
} as const
