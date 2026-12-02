import { formalLessons } from './javascript.ts'

export const javascriptOutline = [
  {
    title: 'Values & Objects · 值与对象',
    lessons: formalLessons.map(({ title, id }) => ({ title, lessonId: id })),
  },
  {
    title: 'Functions & Scope · 函数与作用域',
    lessons: [
      { title: '函数、参数与返回值' },
      { title: '声明、表达式与箭头函数' },
      { title: '词法作用域', lessonId: 'scope' },
      { title: '提升与暂时性死区' },
      { title: '闭包与持有的绑定' },
      { title: '闭包的工程应用' },
      { title: '函数与作用域复习实践' },
    ],
  },
  {
    title: 'Execution Model · 执行模型',
    lessons: [
      { title: '运行环境与宿主 API' },
      { title: '执行上下文与词法环境' },
      { title: '函数调用栈', lessonId: 'call-stack' },
      { title: '递归与返回路径' },
      { title: '异常与栈展开' },
      { title: '可达性与垃圾回收' },
      { title: '执行模型复习实践' },
    ],
  },
  {
    title: 'Object Model · 对象模型',
    lessons: [
      { title: '属性、键与描述符' },
      { title: '原型与原型链' },
      { title: 'this 与调用形式' },
      { title: 'call、apply 与 bind' },
      { title: 'new 与 class' },
      { title: '继承与组合' },
      { title: '对象模型复习实践' },
    ],
  },
  {
    title: 'Asynchronous JavaScript · 异步 JavaScript',
    lessons: [
      { title: '同步、异步与回调' },
      { title: 'Promise 状态与链式传播' },
      { title: 'async 与 await' },
      { title: '任务、微任务与事件循环' },
      { title: '异步失败、取消与并发' },
      { title: '异步复习实践' },
    ],
  },
  {
    title: 'Modern JavaScript · 现代 JavaScript',
    lessons: [
      { title: '解构与 Spread／Rest' },
      { title: 'Map、Set 与键相等' },
      { title: '可迭代对象与迭代器' },
      { title: '生成器与暂停恢复' },
      { title: 'ES Modules 与依赖关系' },
      { title: '异常分类与处理' },
      { title: '现代语法复习实践' },
    ],
  },
  {
    title: 'Browser & Web · 浏览器与 Web',
    lessons: [
      { title: 'DOM 与文档状态' },
      { title: '浏览器事件与传播' },
      { title: 'HTTP、Fetch 与请求结果' },
      { title: '浏览器存储与数据范围' },
      { title: 'Web Worker 与消息' },
      { title: '浏览器安全边界' },
      { title: '浏览器复习实践' },
    ],
  },
  {
    title: 'Engineering & Practice · 工程与实践',
    lessons: [
      { title: 'npm、锁文件与可复现安装' },
      { title: 'Vite、模块边界与构建' },
      { title: '应用状态与数据流' },
      { title: '测试与可重现调试' },
      { title: '性能、测量与真实源码' },
      { title: '工程复习与设计评审' },
      { title: '综合项目与展示' },
    ],
  },
] as const

type OutlineEntry = { lessonId?: string; title: string }

function outlineLessonId(entry: OutlineEntry, number: number) {
  return entry.lessonId ?? 'lesson-' + String(number).padStart(2, '0')
}

export const javascriptOutlineLessons = javascriptOutline
  .flatMap(({ title: module, lessons }, moduleIndex) =>
    (lessons as readonly OutlineEntry[]).map((entry) => ({
      entry,
      module,
      moduleIndex,
    })),
  )
  .map(({ entry, module, moduleIndex }, index) => ({
    id: outlineLessonId(entry, index + 1),
    title: entry.title,
    number: index + 1,
    module,
    moduleIndex,
  }))
