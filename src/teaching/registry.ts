import type { Component } from 'vue'
import type { TeachingBlock } from '../../shared/teaching/schema'
import LessonExperiment from '../components/LessonExperiment.vue'
import LessonQuiz from '../components/LessonQuiz.vue'
import CodingChallengeBlock from './CodingChallengeBlock.vue'
import LessonPractice from './LessonPractice.vue'
import StaticBlock from './StaticBlock.vue'
import ValueClassifier from './ValueClassifier.vue'
import ConfiguredDiagramBlock from './ConfiguredDiagramBlock.vue'
import ConfiguredLabBlock from './ConfiguredLabBlock.vue'

const renderers = {
  explanation: StaticBlock,
  concept: StaticBlock,
  code: StaticBlock,
  diagram: StaticBlock,
  'configured-diagram': ConfiguredDiagramBlock,
  'configured-lab': ConfiguredLabBlock,
  experiment: LessonExperiment,
  comparison: StaticBlock,
  'comparison-table': StaticBlock,
  'value-classifier': ValueClassifier,
  quiz: LessonQuiz,
  prediction: LessonQuiz,
  practice: LessonPractice,
  'coding-challenge': CodingChallengeBlock,
  analysis: StaticBlock,
  knowledge: StaticBlock,
  summary: StaticBlock,
} satisfies Record<TeachingBlock['type'], Component>

export function resolveBlock(type: string): Component | undefined {
  if (Object.hasOwn(renderers, type))
    return renderers[type as keyof typeof renderers]
}
