import completeLessonExample from '../../shared/teaching/examples/scope-generation.json' with { type: 'json' }
import { studioTestLesson, type GenerationLesson } from './catalog.ts'
import type { Draft } from './protocol.ts'
import type { ModelProvider } from './provider.ts'
import { lessonNineOutput, lessonNineParts } from './lesson-nine-mock.ts'
import type { ModelUnit } from './modular-protocol.ts'

const header = { schemaVersion: 1, capabilityGaps: [] }

// An offline fixture based on the already-reviewed lexical-scope preset.
export function mockProvider(
  target: GenerationLesson,
  prior?: Draft,
  blockId?: string,
  unit?: ModelUnit,
  invalidOutput?: string,
): ModelProvider {
  if (
    !['scope', 'lesson-09', studioTestLesson.id].includes(target.id) ||
    (unit && target.id === 'scope')
  )
    throw new Error(
      'Mock 整课支持第 09、11 课及测试课，模块化支持第 09 课及测试课。',
    )
  const index = prior?.lesson.blocks.findIndex(({ id }) => id === blockId) ?? -1
  const replacement =
    prior && index >= 0 ? prior.lesson.blocks[index] : undefined
  const output =
    replacement && prior
      ? {
          ...header,
          item: {
            stage: prior.stages[index],
            block:
              replacement.type === 'analysis'
                ? {
                    ...replacement,
                    disclosure: {
                      ...replacement.disclosure,
                      label: '复核推理',
                    },
                  }
                : {
                    ...replacement,
                    title: '复核：' + (replacement.title ?? '从当前块开始查找'),
                  },
            ...((replacement.type === 'quiz' ||
              replacement.type === 'prediction') && {
              correctOption: prior.grading[replacement.questionId],
            }),
            ...(['quiz', 'prediction', 'practice'].includes(
              replacement.type,
            ) && {
              objectiveIndices: prior.objectiveCoverage?.[replacement.id] ?? [
                0,
              ],
            }),
          },
        }
      : unit === 'body-and-lab'
        ? { body: lessonNineParts.body, lab: lessonNineParts.lab }
        : unit
          ? lessonNineParts[unit]
          : target.id !== 'scope'
            ? lessonNineOutput()
            : completeLessonExample
  return {
    name: 'mock',
    model:
      target.id === 'scope'
        ? 'lexical-scope-fixture-v1'
        : 'lesson-09-fixture-v1',
    estimate: () => 0,
    async complete({ signal }) {
      signal.throwIfAborted()
      return {
        text: invalidOutput ?? JSON.stringify(output),
        usage: { input: 0, output: 0, cachedInput: 0 },
      }
    },
  }
}
