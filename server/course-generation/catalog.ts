import { readFileSync } from 'node:fs'
import { javascriptOutline } from '../../shared/javascript-outline.ts'
import { experiments } from '../../shared/learning.ts'
import { presets, type PresetId } from '../../shared/simulation.ts'
import { javascriptContent } from '../../src/teaching/content/javascript.ts'

const documentation = (filename: URL) =>
  readFileSync(filename, 'utf8').replaceAll('\r\n', '\n')

const rows = documentation(
  new URL('../../docs/课程/JavaScript-from-the-Inside-Out.md', import.meta.url),
).split('\n')
const outline = javascriptOutline.flatMap(({ title: module, lessons }) =>
  lessons.map((lesson) => ({ ...lesson, module })),
)
const ids = outline.map((entry, index) =>
  'lessonId' in entry
    ? String(entry.lessonId)
    : 'lesson-' + String(index + 1).padStart(2, '0'),
)
const presetByLesson: Partial<Record<string, readonly PresetId[]>> = {
  'value-types': experiments['type-labels'],
  values: experiments['primitive-values'],
  'primitive-object': experiments['value-vs-property'],
  conversion: experiments['input-conversion'],
  references: experiments['reference-operations'],
  copies: experiments['nested-copying'],
  'deep-copy': experiments['snapshot-path'],
  check: experiments['cart-draft'],
  scope: ['lexical-scope'],
  'call-stack': ['call-stack'],
}

const outlineCatalog = outline.map((entry, index) => {
  const number = String(index + 1).padStart(2, '0')
  const row = rows.find((line) => line.startsWith('| ' + number + ' '))
  const fields = row
    ?.split('|')
    .slice(1, -1)
    .map((value) => value.trim())
  if (
    !fields ||
    fields.length !== 7 ||
    !fields[0].startsWith(number + ' ' + entry.title)
  )
    throw new Error('正式课程总纲与目录不一致（' + number + '）。')
  const prerequisites = [...fields[2].matchAll(/\d{2}/g)].map(([prior]) => {
    const id = ids[Number(prior) - 1]
    if (!id || Number(prior) >= index + 1) throw new Error('课程总纲先修无效。')
    return id
  })
  const [status, objective, , focus, misconception, experiment, application] =
    fields
  const id = ids[index]
  return {
    number,
    id,
    title: entry.title,
    module: entry.module,
    prerequisites,
    objective,
    focus,
    misconception,
    experiment,
    application,
    status,
    presets: (presetByLesson[id] ?? []).map((preset) => ({
      id: preset,
      frames: presets[preset].frames.length,
      title: presets[preset].title,
    })),
  }
})

export const studioTestLesson = {
  ...outlineCatalog[8],
  number: '57',
  id: 'studio-test-lesson',
  title: '函数调用与返回值 · 发布验收',
  module: 'Studio 测试课程',
  status: '测试',
}

export const generationCatalog = outlineCatalog

export function selectLesson(course: string, lesson: string) {
  const target = [...generationCatalog, studioTestLesson].find(
    ({ id, number }) => id === lesson || number === lesson,
  )
  if (course !== 'javascript' || !target)
    throw new Error('请选择 JavaScript 正式总纲中的课次或课节 ID。')
  return target
}

export type GenerationLesson = ReturnType<typeof selectLesson>
export const acceptedLessons = javascriptContent.modules.flatMap(
  ({ lessons }) => lessons,
)
export const teachingProtocol = () =>
  documentation(new URL('../../docs/教学协议.md', import.meta.url))
export const componentDirectory = () =>
  documentation(new URL('../../docs/教学组件能力目录.md', import.meta.url))

export function technicalReferences(target: GenerationLesson) {
  const ecma = 'https://tc39.es/ecma262/multipage/'
  const references = [
    {
      name: 'ECMAScript 语言类型和值',
      url: ecma + 'ecmascript-data-types-and-values.html',
      scope: '区分语言类型、对象身份与宿主提供的能力。',
    },
    {
      name: 'ECMAScript 函数与类',
      url: ecma + 'ecmascript-language-functions-and-classes.html',
      scope:
        '区分实参与参数、函数调用与 return；没有返回值的调用得到 undefined，打印属于宿主行为。',
    },
    {
      name: 'ECMAScript 执行上下文与环境记录',
      url: ecma + 'executable-code-and-execution-contexts.html',
      scope:
        '名字从定义位置关联的外部环境逐层查找；环境记录和执行上下文是规范模型。',
    },
    {
      name: 'ECMAScript 普通对象与标准内置对象',
      url: ecma + 'ordinary-and-exotic-objects-behaviours.html',
      scope: '核对属性查找、调用和构造的可观察行为。',
    },
    {
      name: 'ECMAScript Promise 对象',
      url: ecma + 'control-abstraction-objects.html#sec-promise-objects',
      scope:
        '核对 Promise 状态、链式处理和迭代协议，任务调度还需核对宿主规范。',
    },
    {
      name: 'HTML Web 应用 API',
      url: 'https://html.spec.whatwg.org/multipage/webappapis.html',
      scope: '核对脚本、宿主环境及事件循环。',
    },
    {
      name: 'DOM 标准',
      url: 'https://dom.spec.whatwg.org/',
      scope: '核对文档树和事件的分派。',
    },
    {
      name: 'Fetch 标准',
      url: 'https://fetch.spec.whatwg.org/',
      scope: '区分 HTTP 响应状态与网络失败。',
    },
    {
      name: 'npm package-lock.json',
      url: 'https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/',
      scope: '锁文件描述安装得到的依赖树。',
    },
    {
      name: 'Vite 构建',
      url: 'https://vite.dev/guide/build.html',
      scope: '核对构建入口、目标与静态产物。',
    },
  ]
  const module = javascriptOutline.findIndex(
    ({ title }) =>
      title ===
      (target.id === studioTestLesson.id
        ? outlineCatalog[8].module
        : target.module),
  )
  return [[0], [1, 2], [1, 2, 5], [1, 3], [4, 5], [0, 4, 5], [5, 6, 7], [8, 9]][
    module
  ].map((index) => references[index])
}
