import {
  importableChange,
  quizIds,
  quizzes,
  type LearningChange,
} from '../../shared/learning'
import { readProgress } from '../preview/lessons'

export function readLegacyLearning(
  storageKey: (key: string) => string,
): LearningChange[] {
  const changes: LearningChange[] = readProgress(storageKey('lessons.v1')).map(
    (lesson) => ({ kind: 'completion', lesson, done: true }),
  )
  try {
    for (const question of quizIds) {
      const saved = localStorage.getItem(storageKey(`answers.v1.${question}`))
      const option = quizzes[question].options.find(
        ({ label }) => label === saved,
      )
      if (option) changes.push({ kind: 'answer', question, choice: option.id })
    }
    const text = localStorage.getItem(storageKey('answers.v1.copy-practice'))
    const practice = importableChange.safeParse({ kind: 'practice', text })
    if (text && practice.success) changes.push(practice.data)
  } catch {
    // A blocked local store leaves the cloud state intact.
  }
  return changes
}
