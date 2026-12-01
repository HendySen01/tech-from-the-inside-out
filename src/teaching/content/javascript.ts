import { javascript } from '../../../shared/javascript'
import { practiceId, quizzes } from '../../../shared/learning'
import { presetSource } from '../../../shared/simulation'
import type {
  InlineContent,
  TeachingCourse,
  TeachingLesson,
} from '../../../shared/teaching/schema'

const text = (...parts: (string | InlineContent)[]): InlineContent[] =>
  parts.map((part) =>
    typeof part === 'string' ? { kind: 'text', text: part } : part,
  )
const code = (value: string) => ({ kind: 'code', text: value }) as const
const sample = (source: string) => ({ language: 'javascript', source })

const content: Record<
  (typeof javascript.lessons)[number]['id'],
  Pick<TeachingLesson, 'objectives' | 'blocks' | 'actions'>
> = {
  values: {
    objectives: [
      '区分变量绑定、原始值和对象身份。',
      '预测给变量重新赋值后的输出。',
    ],
    blocks: [
      {
        type: 'explanation',
        id: 'settings-draft',
        paragraphs: [
          text(
            '假设设置页先从当前配置创建一份编辑草稿。你只修改草稿中的计数，预览却马上变了。要判断哪里共享了数据，先问每个变量当前存着什么值。',
          ),
        ],
      },
      {
        type: 'concept',
        id: 'names-and-identity',
        title: '把名字、值和对象身份分开',
        paragraphs: [
          text(
            '可以把变量绑定想象成一张表。执行 ',
            code('let b = a'),
            ' 时，JavaScript 读取 ',
            code('a'),
            ' 的当前值，再用它初始化 ',
            code('b'),
            '。如果值是数字 ',
            code('1'),
            '，两处各得到 ',
            code('1'),
            '。之后执行 ',
            code('b = 2'),
            '，只有 ',
            code('b'),
            ' 的绑定改变。',
          ),
          text(
            '对象值带有身份。同样的属性内容可以出现在两个不同对象里。图中的 A、B、C 和 D 是用来追踪身份的标签，箭头表示引用关系，帮助你预测读写涉及哪个对象。',
          ),
        ],
      },
      {
        type: 'experiment',
        id: 'primitive-walkthrough',
        experimentId: 'primitive-values',
        runner: 'step-simulation',
        title: '原始值实验',
        modes: ['primitive'],
        prompt: '预测给 b 重新赋值后，a 会读到几。',
      },
    ],
  },
  references: {
    objectives: [
      '沿变量绑定找到对象身份。',
      '比较对象修改、浅拷贝和重新赋值。',
    ],
    blocks: [
      {
        type: 'explanation',
        id: 'shared-settings',
        paragraphs: [
          text(
            '编辑草稿时，如果只执行 ',
            code('const b = a'),
            '，',
            code('b'),
            ' 得到的是原来那个对象。读图时先找变量名，再沿箭头找对象身份，最后读对象卡片上的属性。',
          ),
        ],
      },
      {
        type: 'concept',
        id: 'property-write',
        title: '跟着一次属性写入',
        steps: [
          text(
            code('const a = { count: 1 }'),
            ' 创建对象 A，并把 ',
            code('a'),
            ' 绑定到 A。',
          ),
          text(
            code('const b = a'),
            ' 读取 A 这个对象值。现在 ',
            code('a'),
            ' 和 ',
            code('b'),
            ' 均指向 A。',
          ),
          text(
            code('b.count = 2'),
            ' 先找到 ',
            code('b'),
            ' 指向的对象，再把该对象的 ',
            code('count'),
            ' 写成 ',
            code('2'),
            '。',
            code('const'),
            ' 固定绑定，对象属性仍可改动。',
          ),
          text(
            '读 ',
            code('a.count'),
            ' 和 ',
            code('b.count'),
            ' 时，两次都沿箭头到达 A。',
          ),
        ],
      },
      {
        type: 'experiment',
        id: 'reference-walkthrough',
        experimentId: 'reference-operations',
        runner: 'step-simulation',
        title: '同一份设置的三种操作',
        modes: ['alias', 'copy', 'rebind'],
        prompt:
          '每种方式都从 count = 1 开始。先预测输出，再观察哪条箭头或哪个属性发生变化。',
      },
      {
        type: 'explanation',
        id: 'reassignment',
        paragraphs: [
          text(
            '执行 ',
            code('let b = a'),
            ' 后，',
            code('b = { count: 2 }'),
            ' 会让 ',
            code('b'),
            ' 改指向新对象。执行 ',
            code('b.count = 2'),
            ' 则会写到当前箭头的终点。对象身份也可以用 ',
            code('a === b'),
            ' 检查。',
          ),
        ],
      },
    ],
  },
  copies: {
    objectives: [
      '区分复制外层和复制修改路径。',
      '通过图解解释嵌套身份何时共享。',
    ],
    blocks: [
      {
        type: 'explanation',
        id: 'shallow-copy',
        paragraphs: [
          text(
            code('{ ...a }'),
            ' 创建新外层对象，并把源对象的自有可枚举属性值复制过去。',
            code('meta'),
            ' 的值本身引用了一个对象，复制这个属性后，两张外层卡片各有一条指向同一个嵌套对象的箭头。',
          ),
        ],
      },
      {
        type: 'experiment',
        id: 'nested-walkthrough',
        experimentId: 'nested-copying',
        runner: 'step-simulation',
        title: '复制外层与复制修改路径',
        modes: ['nested', 'nested-copy'],
        prompt:
          '先预测 a.meta.count。沿 b → 外层对象 → meta → 嵌套对象读图，再比较两种输出。',
      },
      {
        type: 'comparison',
        id: 'draft-copy-path',
        title: '设置草稿怎样避免提前修改原数据？',
        cases: [
          {
            description: text(
              '编辑器需要在用户点击保存前保留原配置。只复制外层时，写入草稿的 ',
              code('meta.count'),
              ' 会同时影响原预览。',
            ),
          },
          {
            description: text(
              '复制外层和本次要修改的 ',
              code('meta'),
              ' 后，可以独立编辑计数，其他字段仍沿用原来的值。',
            ),
          },
        ],
      },
    ],
  },
  check: {
    objectives: ['用对象身份解释输出。', '编写保留原计数的独立设置草稿。'],
    blocks: [
      {
        type: 'quiz',
        id: 'reference-check',
        questionId: 'reference-understanding',
        title: quizzes['reference-understanding'].title,
        question: '共享引用时，b.count = 2 改动了什么？',
        options: [...quizzes['reference-understanding'].options],
        correctFeedback: '答对了。两个绑定继续指向对象 A。',
        hint: '沿着 b 的箭头找到写入发生的位置。',
        analysis: {
          label: '查看解析',
          body: text(
            'b.count 是对象属性的位置。赋值更新对象 A 的属性，a 和 b 的绑定仍指向 A。',
          ),
        },
      },
      {
        type: 'prediction',
        id: 'nested-check',
        questionId: 'nested-output',
        title: quizzes['nested-output'].title,
        question: '这段代码最后输出什么？',
        sample: sample(presetSource('nested')),
        options: [...quizzes['nested-output'].options],
        correctFeedback: '答对了。两次读取到达同一个嵌套对象。',
        hint: '先画出 A.meta 和 B.meta 的箭头，再追踪 count 写到哪里。',
        analysis: {
          label: '查看解析',
          body: text(
            '展开只复制外层。两边的 meta 都指向对象 C，因此把 C.count 改成 2 后，两次读取都得到 2。',
          ),
        },
      },
      {
        type: 'practice',
        id: 'settings-practice',
        practiceId,
        title: '独立实践',
        responseLabel: '代码与解释',
        prompt: text(
          '为以下配置创建草稿，把草稿的 ',
          code('meta.count'),
          ' 更新为 ',
          code('3'),
          '，同时保留原计数 ',
          code('1'),
          '。写出代码，并说明 ',
          code('draft === config'),
          ' 和 ',
          code('draft.meta === config.meta'),
          ' 的结果。',
        ),
        sample: sample("const config = { name: 'Lab', meta: { count: 1 } }"),
        analysis: {
          label: '查看参考答案',
          sample: sample(
            'const draft = { ...config, meta: { ...config.meta } }\ndraft.meta.count = 3',
          ),
          body: text(
            '两次身份比较都得到 ',
            code('false'),
            '，因为外层和 ',
            code('meta'),
            ' 都新建了对象。原计数仍为 ',
            code('1'),
            '，草稿计数为 ',
            code('3'),
            '。',
          ),
        },
      },
      {
        type: 'summary',
        id: 'review',
        title: '回顾与下一步',
        points: [
          text(
            '遇到 ',
            code('b = …'),
            ' 时检查绑定变化，遇到 ',
            code('b.count = …'),
            ' 时沿引用找到被写入的对象。',
          ),
          text(
            '若嵌套题答错，返回',
            {
              kind: 'lesson-link',
              lessonId: 'copies',
              text: '浅拷贝与嵌套对象',
            },
            '，比较两条 ',
            code('meta'),
            ' 箭头。',
          ),
        ],
      },
    ],
    actions: [
      { target: 'playground', label: '在实验室复现', preset: 'nested-copy' },
      { target: 'paths', label: '返回学习路线' },
    ],
  },
}

export const javascriptContent: TeachingCourse = {
  schemaVersion: 1,
  course: {
    id: javascript.slug,
    title: javascript.title,
    version: javascript.version,
  },
  modules: [
    {
      id: javascript.module.slug,
      title: javascript.module.title,
      introduction: {
        mark: 'JS',
        label: 'JAVASCRIPT · 值与对象',
        heading: '对象为什么会一起变？',
        description: '从一次意外修改出发，预测属性读取结果，再用逐行实验检验。',
      },
      lessons: javascript.lessons.map(({ id, title, prerequisites }) => ({
        id,
        title,
        prerequisites: [...prerequisites],
        ...content[id],
      })),
    },
  ],
}
