import { javascript } from '../../shared/javascript'
import { javascriptOutlineLessons } from '../../shared/javascript-outline'
import { lessonIds, type LessonId } from '../../shared/learning'
import type { OfficialRelease } from '../../shared/teaching/releases'

export const lessons = javascript.lessons.map((lesson) => ({
  ...lesson,
  duration: `${lesson.durationMinutes} 分钟`,
}))

export type { LessonId }
export type LearningLesson = {
  id: LessonId
  title: string
  duration: string
  description: string
  stage: 'formal' | 'preview'
  prerequisites: readonly string[]
}

export function availableLessons(
  releases: readonly OfficialRelease[],
): LearningLesson[] {
  const byId = new Map(releases.map(({ lesson }) => [lesson.id, lesson]))
  const formal = javascriptOutlineLessons.flatMap<LearningLesson>(({ id }) => {
    const release = byId.get(id)
    const base = lessons.find(
      (lesson) => lesson.id === id && lesson.stage === 'formal',
    )
    if (!release) return base ? [base] : []
    return [
      {
        id: id as LessonId,
        title: release.title,
        duration: `${release.durationMinutes ?? 15} 分钟`,
        description: release.objectives[0],
        stage: 'formal' as const,
        prerequisites: release.prerequisites,
      },
    ]
  })
  return [
    ...formal,
    ...lessons.filter(({ id, stage }) => stage === 'preview' && !byId.has(id)),
  ]
}

export function readProgress(progressKey: string): LessonId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(progressKey) ?? '[]')
    return Array.isArray(saved)
      ? lessonIds.filter((id) => saved.includes(id))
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
