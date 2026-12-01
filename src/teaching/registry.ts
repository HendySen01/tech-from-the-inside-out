import type { Component } from 'vue'
import type { TeachingBlock } from '../../shared/teaching/schema'
import LessonExperiment from '../components/LessonExperiment.vue'
import LessonQuiz from '../components/LessonQuiz.vue'
import LessonPractice from './LessonPractice.vue'
import StaticBlock from './StaticBlock.vue'

const renderers = {
  explanation: StaticBlock,
  concept: StaticBlock,
  code: StaticBlock,
  diagram: StaticBlock,
  experiment: LessonExperiment,
  comparison: StaticBlock,
  quiz: LessonQuiz,
  prediction: LessonQuiz,
  practice: LessonPractice,
  analysis: StaticBlock,
  knowledge: StaticBlock,
  summary: StaticBlock,
} satisfies Record<TeachingBlock['type'], Component>

export function resolveBlock(type: string): Component | undefined {
  if (Object.hasOwn(renderers, type))
    return renderers[type as keyof typeof renderers]
}
