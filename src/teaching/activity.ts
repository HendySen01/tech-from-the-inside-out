import { learningCourse, lessonIds } from '../../shared/learning'
import type { LessonAddress } from '../../shared/teaching/schema'

export function workspaceLesson(address: LessonAddress) {
  if (
    address.course.id !== learningCourse.course ||
    address.course.version !== learningCourse.version
  )
    return
  return lessonIds.find((lesson) => lesson === address.lessonId)
}

export function localActivityKey(
  address: LessonAddress,
  type: 'quiz' | 'practice',
  id: string,
) {
  return `teaching.${address.course.id}.v${address.course.version}.${address.lessonId}.${type}.${id}`
}
