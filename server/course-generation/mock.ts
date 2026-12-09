import completeLessonExample from '../../shared/teaching/examples/scope-generation.json' with { type: 'json' }
import { studioTestLesson, type GenerationLesson } from './catalog.ts'
import type { Draft } from './protocol.ts'
import { deepSeekProvider, type ModelProvider } from './provider.ts'
import { setTimeout as delay } from 'node:timers/promises'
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
  hybrid = false,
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
                : replacement.type === 'coding-challenge'
                  ? {
                      ...replacement,
                      challenge: {
                        ...replacement.challenge,
                        title: '复核：' + replacement.challenge.title,
                      },
                    }
                  : {
                      ...replacement,
                      title:
                        '复核：' + (replacement.title ?? '从当前块开始查找'),
                    },
            ...((replacement.type === 'quiz' ||
              replacement.type === 'prediction') && {
              correctOption: prior.grading[replacement.questionId],
            }),
            ...(['quiz', 'prediction', 'practice', 'coding-challenge'].includes(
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
        text:
          invalidOutput ??
          (hybrid && unit === 'body'
            ? fixtureMarkdown()
            : JSON.stringify(
                hybrid && unit === 'assessment' ? fixtureAssessment() : output,
              )),
        usage: { input: 0, output: 0, cachedInput: 0 },
      }
    },
  }
}

function fixtureMarkdown() {
  const { opening, explanation, summary } = lessonNineParts.body
  const plain = (spans: { text: string }[]) =>
    spans.map(({ text }) => text).join('')
  const first = opening[0].block
  const second = explanation[0].block
  const end = summary[0].block
  return [
    '# Understand',
    '## ' + first.title,
    '',
    ...first.paragraphs!.map(plain),
    '',
    '```javascript',
    opening[1].block.sample!.source,
    '```',
    '',
    '# Explain',
    '## ' + second.title,
    '',
    ...second.paragraphs.map(plain),
    '',
    '# Review',
    '## ' + end.title,
    ...end.points.map((point) => '- ' + plain(point)),
  ].join('\n')
}

function fixtureAssessment() {
  const { prediction, practice, review } = lessonNineParts.assessment
  const plain = (spans: { text: string }[]) =>
    spans.map(({ text }) => text).join('')
  const analysis = ({
    label,
    body,
  }: (typeof prediction)[number]['block']['analysis']) => ({
    label,
    body: plain(body),
  })
  const choice = ({
    block,
    correctOptionIndex,
    objectiveIndices,
  }: (typeof prediction)[number] | (typeof review)[number]) => ({
    title: block.title,
    question: block.question,
    options: block.options.map(({ label }) => label),
    correctOptionIndex,
    objectiveIndices,
    correctFeedback: block.correctFeedback,
    hint: block.hint,
    analysis: analysis(block.analysis),
  })
  return {
    prediction: prediction.map((item) => ({
      ...choice(item),
      source: item.block.sample.source,
    })),
    practice: practice.map(({ block, objectiveIndices }) => ({
      title: block.title,
      responseLabel: block.responseLabel,
      prompt: plain(block.prompt),
      source: block.sample.source,
      objectiveIndices,
      analysis: analysis(block.analysis),
    })),
    review: review.map(choice),
  }
}

export function mockStreamingProvider(
  fixture: ModelProvider,
  model: string,
  thinking: string,
  unit: ModelUnit,
): ModelProvider {
  const provider = deepSeekProvider(
    {
      DEEPSEEK_API_KEY: 'sk-offline-transport-fixture',
      DEEPSEEK_MODEL: model,
      DEEPSEEK_THINKING: thinking,
      DEEPSEEK_OUTPUT_MODE: 'responses-json-schema',
    },
    async (_url, init) => {
      const signal = init!.signal!
      const { text } = await fixture.complete({
        system: '',
        user: '',
        maxTokens: 10000,
        signal,
      })
      const encoder = new TextEncoder()
      const output = [
        {
          type: 'message',
          role: 'assistant',
          content: [{ type: 'output_text', text }],
        },
      ]
      const usage = {
        input_tokens: 0,
        output_tokens: 0,
        input_tokens_details: { cached_tokens: 0 },
      }
      let offset = 0
      let sequence = 0
      const send = (
        controller: ReadableStreamDefaultController,
        type: string,
        body: object,
      ) =>
        controller.enqueue(
          encoder.encode(
            'event: ' +
              type +
              '\ndata: ' +
              JSON.stringify({ type, sequence_number: sequence++, ...body }) +
              '\n\n',
          ),
        )
      return new Response(
        new ReadableStream({
          async pull(controller) {
            await delay(offset === 0 ? 150 : 30, undefined, { signal })
            if (!sequence)
              send(controller, 'response.created', {
                response: {
                  id: 'mock-' + unit,
                  status: 'in_progress',
                  usage: null,
                },
              })
            if (offset >= text.length) {
              send(controller, 'response.completed', {
                response: {
                  id: 'mock-' + unit,
                  status: 'completed',
                  model,
                  output,
                  usage,
                },
              })
              controller.close()
              return
            }
            const delta = text.slice(offset, offset + 500)
            send(controller, 'response.output_text.delta', { delta })
            offset += delta.length
          },
        }),
        { headers: { 'Content-Type': 'text/event-stream' } },
      )
    },
    { connectMs: 1000, idleMs: 2000 },
  )
  return {
    ...provider,
    name: 'mock',
    model: fixture.model,
    estimate: () => 0,
    estimateCny: undefined,
  }
}
