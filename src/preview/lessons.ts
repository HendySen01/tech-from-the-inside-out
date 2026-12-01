export const lessons = [
  {
    id: 'values',
    title: '值与绑定',
    description: '用两个数字变量观察赋值如何保留各自的值。',
    duration: '3 分钟',
    prerequisites: [],
  },
  {
    id: 'references',
    title: '对象与引用',
    description: '跟踪变量绑定，解释为什么修改 b.count 也会影响 a.count。',
    duration: '10 分钟',
    prerequisites: ['values'],
  },
  {
    id: 'copies',
    title: '浅拷贝与嵌套对象',
    description: '区分复制外层对象和复制它的全部嵌套数据。',
    duration: '8 分钟',
    prerequisites: ['references'],
  },
  {
    id: 'check',
    title: '检验心智模型',
    description: '预测引用变化后的输出，并用实验验证你的解释。',
    duration: '8 分钟',
    prerequisites: ['references', 'copies'],
  },
] as const

export type LessonId = (typeof lessons)[number]['id']

export const lessonEdges = lessons.flatMap((lesson) =>
  lesson.prerequisites.map((from) => ({ from, to: lesson.id })),
)

const progressKey = 'inside-out.preview.lessons.v1'

export function readProgress(): LessonId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(progressKey) ?? '[]')
    return Array.isArray(saved)
      ? lessons
          .filter((lesson) => saved.includes(lesson.id))
          .map((lesson) => lesson.id)
      : []
  } catch {
    return []
  }
}

export function saveProgress(completed: LessonId[]): boolean {
  try {
    localStorage.setItem(progressKey, JSON.stringify(completed))
    return true
  } catch {
    return false
  }
}
