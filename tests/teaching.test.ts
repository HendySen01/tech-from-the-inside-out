// @vitest-environment jsdom
import { createApp, nextTick } from 'vue'
import { expect, test } from 'vitest'
import {
  formalLessons,
  javascript,
  javascriptStorageOrder,
} from '../shared/javascript.ts'
import {
  experiments,
  labLessons,
  practices,
  quizzes,
} from '../shared/learning.ts'
import { teachingBlock, validateCourse } from '../shared/teaching/schema.ts'
import { javascriptContent } from '../src/teaching/content/javascript'
import CourseClassroom from '../src/teaching/CourseClassroom.vue'
import { resolveBlock } from '../src/teaching/registry'
import { pythonFixture } from './fixtures/teaching-course.ts'
import { frameLine, presets } from '../shared/simulation.ts'

test('keeps the JavaScript v1 identity and each persisted activity', () => {
  const { slug: id, version } = javascript
  const result = validateCourse(javascriptContent, { id, version })
  expect(result.ok).toBe(true)
  if (!result.ok) return
  const [module] = result.data.modules
  expect(module.id).toBe(javascript.module.slug)
  expect(
    module.lessons.map(({ id, title, prerequisites }) => ({
      id,
      title,
      prerequisites,
    })),
  ).toEqual(
    javascript.lessons.map(({ id, title, prerequisites }) => ({
      id,
      title,
      prerequisites,
    })),
  )
  const seen: string[] = []
  for (const lesson of module.lessons) {
    for (const block of lesson.blocks) {
      expect(resolveBlock(block.type)).toBeTruthy()
      if (block.type === 'quiz' || block.type === 'prediction') {
        const quiz = quizzes[block.questionId as keyof typeof quizzes]
        expect(quiz.lesson).toBe(lesson.id)
        expect(quiz.options).toEqual(block.options)
        expect(block).not.toHaveProperty('correct')
        seen.push(block.questionId)
      }
      if (block.type === 'practice') {
        expect(practices[block.practiceId as keyof typeof practices]).toBe(
          lesson.id,
        )
        seen.push(block.practiceId)
      }
      if (block.type === 'experiment') {
        expect(block.modes).toEqual(
          experiments[block.experimentId as keyof typeof experiments],
        )
        expect(
          block.modes.every((mode) => labLessons[mode] === lesson.id),
        ).toBe(true)
        seen.push(block.experimentId)
      }
    }
  }
  expect(seen).toHaveLength(
    Object.keys(quizzes).length +
      Object.keys(practices).length +
      Object.keys(experiments).length -
      1,
  )
  expect(new Set(seen).size).toBe(seen.length)
  expect(seen).toEqual(
    expect.arrayContaining([
      'primitive-values',
      'reference-operations',
      'nested-copying',
      'reference-understanding',
      'nested-output',
      'copy-practice',
      'call-stack-output',
      'stack-walkthrough',
      'stack-practice',
      'scope-output',
      'scope-lookup',
      'scope-practice',
    ]),
  )
  expect(javascriptStorageOrder.slice(0, 6)).toEqual([
    'values',
    'references',
    'copies',
    'check',
    'call-stack',
    'scope',
  ])
  expect([...javascriptStorageOrder].sort()).toEqual(
    javascript.lessons.map(({ id }) => id).sort(),
  )
  expect(formalLessons).toHaveLength(8)
  for (const [index, lesson] of module.lessons.entries()) {
    expect(
      lesson.prerequisites.every(
        (id) => module.lessons.findIndex((entry) => entry.id === id) < index,
      ),
    ).toBe(true)
    if (!formalLessons.some(({ id }) => id === lesson.id)) continue
    const phases = [
      'concept',
      'prediction',
      'experiment',
      'analysis',
      'quiz',
      'practice',
      'summary',
      'knowledge',
    ]
    let last = -1
    for (const phase of phases) {
      last = lesson.blocks.findIndex(
        ({ type }, position) => position > last && type === phase,
      )
      expect(last).toBeGreaterThanOrEqual(0)
    }
  }
})

test('uses snapshot lines when calls jump and lexical lookup stays on the same line', async () => {
  const originalPath = location.pathname + location.search + location.hash
  const root = document.createElement('div')
  const app = createApp(CourseClassroom, { content: javascriptContent })
  app.mount(root)
  try {
    for (const { lesson, preset, lines, output } of [
      {
        lesson: 'call-stack',
        preset: 'call-stack',
        lines: [7, 5, 2, 5, 7],
        output: '7',
      },
      {
        lesson: 'scope',
        preset: 'lexical-scope',
        lines: [1, 3, 5, 6, 6, 6],
        output: '12',
      },
    ] as const) {
      history.replaceState(null, '', '#' + lesson)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      await nextTick()
      expect(root.querySelectorAll('.lesson-section')).toHaveLength(1)
      const experiment = root.querySelector(`#${lesson} .experiment`)!
      const next =
        experiment.querySelector<HTMLButtonElement>('.actions .primary')!
      const back =
        experiment.querySelectorAll<HTMLButtonElement>('.actions button')[1]
      expect(presets[preset].frames.map(frameLine)).toEqual(lines)
      for (const [index, line] of lines.entries()) {
        expect(
          experiment.querySelectorAll('[aria-current="step"]'),
        ).toHaveLength(1)
        expect(
          experiment.querySelector('.active-code-row > span')?.textContent,
        ).toBe(String(line))
        expect(experiment.querySelectorAll('.execution-active')).toHaveLength(1)
        if (index < lines.length - 1) {
          expect(experiment.querySelector('.console-result')).toBeNull()
          next.click()
          await nextTick()
        }
      }
      expect(next.disabled).toBe(true)
      expect(
        experiment.querySelector('.console-result code')?.textContent,
      ).toBe(output)
      back.click()
      await nextTick()
      expect(experiment.querySelector('.console-result')).toBeNull()
      expect(next.disabled).toBe(false)
    }
  } finally {
    app.unmount()
    history.replaceState(null, '', originalPath)
  }
})

test('matches JavaScript behavior for conversion, identity and structured cloning', () => {
  const raw = '02'
  const count = Number(raw)
  // The intentionally loose comparison is the behavior this preset teaches.
  const compare = (left: unknown, right: unknown) => left == right
  expect(presets.conversion.frames.at(-1)?.output).toBe(
    [
      raw + 1,
      count === 2,
      (raw as unknown) === count,
      compare(raw, count),
    ].join(' '),
  )
  const view = { meta: { count: 1 }, theme: { dark: true } }
  const snapshot = structuredClone(view)
  const next = { ...view, meta: { ...view.meta, count: 2 } }
  view.meta.count = 3
  expect(snapshot.theme).not.toBe(view.theme)
  expect(presets['deep-copy'].frames.at(-1)?.output).toBe(
    [snapshot.meta.count, next.meta.count, next.theme === view.theme].join(' '),
  )
})

test('rejects unknown versions, unknown components, injected answer keys and inconsistent IDs', () => {
  expect(validateCourse({ ...pythonFixture, schemaVersion: 2 })).toMatchObject({
    ok: false,
    message: '课程格式版本不受支持。',
  })
  expect(
    validateCourse(pythonFixture, { id: 'python-test', version: 4 }),
  ).toMatchObject({
    ok: false,
    message: '找不到请求的课程版本。',
  })
  const bad = JSON.parse(JSON.stringify(pythonFixture))
  const blocks = bad.modules[0].lessons[0].blocks
  blocks[0].type = 'arbitrary-html'
  expect(validateCourse(bad)).toMatchObject({
    ok: false,
    path: 'modules.0.lessons.0.blocks.0.type',
  })
  expect(resolveBlock('arbitrary-html')).toBeUndefined()
  expect(resolveBlock('constructor')).toBeUndefined()
  blocks[0] = blocks[1]
  expect(validateCourse(bad)).toMatchObject({
    ok: false,
    message: expect.stringContaining('内容块 ID 重复'),
  })

  const question = javascriptContent.modules[0].lessons
    .find(({ id }) => id === 'check')!
    .blocks.find(({ type }) => type === 'quiz')
  expect(
    teachingBlock.safeParse({ ...question, correct: 'object-a' }).success,
  ).toBe(false)
  expect(
    teachingBlock.safeParse({
      type: 'diagram',
      id: 'bad',
      title: 'Snapshot',
      preset: 'alias',
      step: 999,
    }).success,
  ).toBe(false)
  expect(
    teachingBlock.safeParse({
      type: 'experiment',
      id: 'bad',
      experimentId: 'fake',
      title: 'Unsafe',
      prompt: 'test',
      runner: 'eval',
      modes: ['alias'],
    }).success,
  ).toBe(false)
})

test('renders the second course without a new page and shows an error for invalid blocks', async () => {
  const root = document.createElement('div')
  const app = createApp(CourseClassroom, { content: pythonFixture })
  app.mount(root)
  try {
    expect(root.querySelector('h1')?.textContent).toBe('按键读取')
    expect(root.querySelector('a[href="#lookup"]')).not.toBeNull()
    expect(root.querySelector('#lookup')?.textContent).toContain('映射')
    expect(
      root.querySelector('#lookup .lesson-block p')?.textContent,
    ).toContain('<strong>键和值</strong>')
    expect(root.querySelector('#lookup p strong')).toBeNull()
    const code = root.querySelector('code[data-language="python"]')
    expect(code?.textContent).toContain('<script> 示例')
    expect(code?.querySelector('script')).toBeNull()
    const disclosure = root.querySelector<HTMLDetailsElement>(
      '.lesson-block details',
    )!
    disclosure.querySelector('summary')!.click()
    await nextTick()
    expect(disclosure.open).toBe(true)
    expect(disclosure.textContent).toContain('表达式按 name 查找对应的值。')
  } finally {
    app.unmount()
  }

  const broken = structuredClone(pythonFixture)
  Object.assign(broken.modules[0].lessons[0].blocks[0], {
    type: 'unregistered',
  })
  const rejected = createApp(CourseClassroom, { content: broken })
  rejected.mount(root)
  try {
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      '未知内容块',
    )
    expect(root.querySelector('.lesson-section')).toBeNull()
  } finally {
    rejected.unmount()
  }
})
