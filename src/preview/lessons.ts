import { javascript } from '../../shared/javascript'

export const lessons = javascript.lessons.map((lesson) => ({
  ...lesson,
  duration: `${lesson.durationMinutes} 分钟`,
}))

export type LessonId = (typeof lessons)[number]['id']
export const formalLessons = lessons.filter(({ stage }) => stage === 'formal')
export const previewLessonIds = lessons
  .filter(({ stage }) => stage === 'preview')
  .map(({ id }) => id)

export const lessonEdges = lessons.flatMap((lesson) =>
  lesson.prerequisites.map((from) => ({ from, to: lesson.id })),
)

export function readProgress(progressKey: string): LessonId[] {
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

export function saveProgress(
  progressKey: string,
  completed: LessonId[],
): boolean {
  try {
    localStorage.setItem(progressKey, JSON.stringify(completed))
    return true
  } catch {
    return false
  }
}
