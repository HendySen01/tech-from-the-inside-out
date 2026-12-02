import { presetSource } from '../../shared/simulation.ts'
import type { InlineContent } from '../../shared/teaching/schema.ts'
import type { GenerationLesson } from './catalog.ts'
import type { Draft } from './protocol.ts'
import type { ModelProvider } from './provider.ts'

const text = (value: string): InlineContent[] => [{ kind: 'text', text: value }]
const sample = { language: 'javascript', source: presetSource('lexical-scope') }

// An offline fixture based on the already-reviewed lexical-scope preset.
export function mockProvider(
  target: GenerationLesson,
  prior?: Draft,
  blockId?: string,
): ModelProvider {
  if (target.id !== 'scope')
    throw new Error('Mock 固定夹具适用于 JavaScript 第 11 课（scope）。')
  const index = prior?.lesson.blocks.findIndex(({ id }) => id === blockId) ?? -1
  const replacement =
    prior && index >= 0 ? prior.lesson.blocks[index] : undefined
  const header = { schemaVersion: 1, capabilityGaps: [] }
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
          },
        }
      : {
          ...header,
          objectives: [target.objective, '用逐层查找解释同名绑定的遮蔽。'],
          priorKnowledge: ['能指出代码块的边界，并读懂 const 声明。'],
          durationMinutes: 20,
          items: [
            {
              stage: 'understand',
              block: {
                type: 'explanation',
                id: 'opening',
                title: '两个 rate，表达式会读哪一个？',
                paragraphs: [
                  text(
                    '内层块只有 total，外面却有两个同名 rate。先指出表达式写在哪里，再决定从哪一层开始找。',
                  ),
                ],
              },
            },
            {
              stage: 'predict',
              block: {
                type: 'prediction',
                id: 'prediction',
                questionId: 'temp-prediction',
                title: '先预测输出',
                question: '这段代码会打印什么？',
                sample,
                options: [
                  { id: 'eight', label: '8' },
                  { id: 'twelve', label: '12' },
                  { id: 'error', label: '抛出 ReferenceError' },
                ],
                correctFeedback: '找到了离表达式最近的 rate。',
                hint: '先在表达式所在的块找，再逐层向外。',
                analysis: {
                  label: '查看推理',
                  body: text(
                    '内层块的 total 是 4。它没有声明 rate，于是外层块的 rate = 3 命中，输出是 12。',
                  ),
                },
              },
              correctOption: 'twelve',
            },
            {
              stage: 'experiment',
              block: {
                type: 'experiment',
                id: 'trace',
                experimentId: 'temp-trace',
                runner: 'step-simulation',
                title: '逐层观察查找',
                prompt:
                  '逐步观察第 6 行。记下 rate 在哪一层未命中，又在哪一层命中。',
                modes: ['lexical-scope'],
              },
            },
            {
              stage: 'explain',
              block: {
                type: 'concept',
                id: 'explain',
                title: '找到绑定后，查找在哪里停？',
                paragraphs: [
                  text(
                    '内层找不到 rate，于是在它的外层块找到 3 并停止。脚本中的 2 仍存在，但这次读取不会到达脚本作用域。',
                  ),
                ],
              },
            },
            {
              stage: 'build',
              block: {
                type: 'practice',
                id: 'practice',
                practiceId: 'temp-practice',
                title: '去掉一个声明再推演',
                prompt: text(
                  '在编辑框抄下示例并删除外层块的 rate 声明。写下新的查找路线与输出。',
                ),
                responseLabel: '查找路线和输出',
                sample,
                analysis: {
                  label: '查看参考过程',
                  body: text(
                    '外层块已无 rate，查找继续到脚本并得到 2，输出由 12 变成 8。',
                  ),
                },
              },
            },
            {
              stage: 'review',
              block: {
                type: 'summary',
                id: 'review',
                title: '复盘查找路线',
                points: [
                  text(
                    '从表达式所在的作用域开始。每层先查当前名字，没命中才向外。',
                  ),
                ],
              },
            },
            {
              stage: 'review',
              block: {
                type: 'knowledge',
                id: 'connections',
                title: '回看绑定',
                links: [{ lessonId: 'values', label: '变量、绑定与赋值' }],
              },
            },
          ],
        }
  return {
    name: 'mock',
    model: 'lexical-scope-fixture-v1',
    estimate: () => 0,
    async complete({ signal }) {
      signal.throwIfAborted()
      return {
        text: JSON.stringify(output),
        usage: { input: 0, output: 0, cachedInput: 0 },
      }
    },
  }
}
