import { javascript } from '../../../shared/javascript'
import { practiceId, quizzes } from '../../../shared/learning'
import { presetSource } from '../../../shared/simulation'
import { formalLesson } from './module-one'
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

const content: Partial<
  Record<
    (typeof javascript.lessons)[number]['id'],
    Pick<TeachingLesson, 'objectives' | 'blocks' | 'actions'>
  >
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
          text(
            '接着学习',
            { kind: 'lesson-link', lessonId: 'call-stack', text: '函数调用栈' },
            '，跟踪进入函数后参数如何绑定。',
          ),
        ],
      },
    ],
    actions: [
      { target: 'playground', label: '在实验室复现', preset: 'nested-copy' },
      { target: 'paths', label: '返回学习路线' },
    ],
  },
  'call-stack': {
    objectives: ['追踪函数入栈、返回和出栈。', '指出每次返回后恢复的调用点。'],
    blocks: [
      {
        type: 'concept',
        id: 'stack-model',
        title: '调用者在哪里等？',
        paragraphs: [
          text(
            '函数可以在求值途中调用另一个函数。每次调用都有自己的参数和执行位置。图中把这些信息放在栈帧里，栈顶表示当前执行的位置。',
          ),
        ],
      },
      {
        type: 'prediction',
        id: 'stack-prediction',
        questionId: 'call-stack-output',
        title: quizzes['call-stack-output'].title,
        question: 'console.log 会打印什么？',
        options: [...quizzes['call-stack-output'].options],
        sample: sample(presetSource('call-stack')),
        guidance: '先选一个结果，再用下方实验追踪返回值。',
        correctFeedback: '预测正确。接着找出每个返回值由谁接收。',
        hint: '再想想内层函数返回之后，外层表达式还要完成哪一步。',
        analysis: {
          label: '查看预测解析',
          body: text(
            code('double(3)'),
            ' 返回 6。',
            code('total(3)'),
            ' 恢复后加 1，脚本最终打印 7。',
          ),
        },
      },
      {
        type: 'experiment',
        id: 'stack-experiment',
        experimentId: 'stack-walkthrough',
        runner: 'step-simulation',
        title: '跟着栈帧走一遍',
        prompt: '单步观察高亮从第 7 行跳到第 5 行和第 2 行，再原路回到调用点。',
        modes: ['call-stack'],
      },
      {
        type: 'analysis',
        id: 'stack-explain',
        disclosure: {
          label: '解释为什么第 5 行会再次高亮',
          body: text(
            code('total'),
            ' 要等待 ',
            code('double(n)'),
            ' 的返回值才能完成原表达式。返回后栈顶恢复为 ',
            code('total'),
            '，它在同一行继续求值。',
          ),
        },
      },
      {
        type: 'practice',
        id: 'stack-build',
        practiceId: 'stack-practice',
        title: '练习：改写一次调用',
        prompt: text(
          '把 ',
          code('total(3)'),
          ' 改成 ',
          code('total(5)'),
          '。写下最深时从栈顶到底的调用顺序、两个返回值和最终输出。',
        ),
        responseLabel: '你的调用顺序和解释',
        analysis: {
          label: '查看参考推演',
          body: text(
            '栈顶到底是 double(5)、total(5)、脚本。double 返回 10，total 返回 11，脚本打印 11。',
          ),
        },
      },
      {
        type: 'summary',
        id: 'stack-review',
        title: '回顾调用与返回',
        points: [
          text('进入函数时压入栈帧，返回时弹出栈帧。'),
          text('当前源码行可以跳转或再次高亮。用调用点与返回值解释执行顺序。'),
        ],
      },
      {
        type: 'knowledge',
        id: 'stack-links',
        title: '继续学习',
        links: [{ lessonId: 'scope', label: '词法作用域：变量会从哪里找到？' }],
      },
    ],
    actions: [
      { target: 'playground', label: '在实验室复现', preset: 'call-stack' },
    ],
  },
  scope: {
    objectives: [
      '从表达式所在位置沿词法嵌套逐层查找。',
      '解释同名局部绑定如何遮蔽外层绑定。',
    ],
    blocks: [
      {
        type: 'concept',
        id: 'scope-model',
        title: '同名变量怎么选？',
        paragraphs: [
          text(
            '用 ',
            code('const'),
            ' 声明的变量属于它所在的块或脚本。读取名字时从当前作用域向外查找，找到第一个同名绑定就停止。外层是谁由源码的嵌套位置决定。',
          ),
        ],
      },
      {
        type: 'prediction',
        id: 'scope-prediction',
        questionId: 'scope-output',
        title: quizzes['scope-output'].title,
        question: '内层块中的 console.log 会打印什么？',
        options: [...quizzes['scope-output'].options],
        sample: sample(presetSource('lexical-scope')),
        guidance: '先圈出离表达式最近的同名声明，再选一个结果。',
        correctFeedback: '预测正确。接着验证查找在哪里停止。',
        hint: '依次检查内层块、外层块和脚本作用域。找到绑定时就停下。',
        analysis: {
          label: '查看预测解析',
          body: text(
            '内层块提供 ',
            code('total = 4'),
            '，外层块提供 ',
            code('rate = 3'),
            '，所以打印 12。',
          ),
        },
      },
      {
        type: 'experiment',
        id: 'scope-experiment',
        experimentId: 'scope-lookup',
        runner: 'step-simulation',
        title: '逐层跟踪名字查找',
        prompt:
          '停在第 6 行观察两次查找。同一行可以对应多个状态，注意 rate 在哪一层找到。',
        modes: ['lexical-scope'],
      },
      {
        type: 'analysis',
        id: 'scope-explain',
        disclosure: {
          label: '解释脚本中的 rate 为什么没有被选中',
          body: text(
            '外层块的 ',
            code('rate'),
            ' 遮蔽了脚本中的同名绑定。两处声明各自保留自己的值。在第 6 行找到外层块的绑定后，搜索就结束了。',
          ),
        },
      },
      {
        type: 'practice',
        id: 'scope-build',
        practiceId: 'scope-practice',
        title: '练习：删掉一层声明',
        prompt: text(
          '想象删掉第 3 行的 ',
          code('const rate = 3'),
          '。写出查找 rate 经过的作用域、第一次命中的位置和输出。',
        ),
        responseLabel: '你的查找路径和解释',
        analysis: {
          label: '查看参考推演',
          body: text(
            '内层块和外层块都没有 rate，下一层脚本作用域提供 rate = 2。因此输出 8。',
          ),
        },
      },
      {
        type: 'summary',
        id: 'scope-review',
        title: '回顾作用域与遮蔽',
        points: [
          text('列出表达式所在的块及其外层作用域，逐层检查绑定。'),
          text('找到第一个同名绑定便停止。遮蔽只改变当前位置解析到哪个绑定。'),
        ],
      },
      {
        type: 'knowledge',
        id: 'scope-links',
        title: '关联知识',
        links: [
          { lessonId: 'values', label: '值与绑定：一个名字绑定什么值？' },
          { lessonId: 'call-stack', label: '函数调用栈：当前执行的是谁？' },
        ],
      },
    ],
    actions: [
      { target: 'playground', label: '在实验室复现', preset: 'lexical-scope' },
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
        label: 'JAVASCRIPT · MODULE 1',
        heading: 'Values & Objects · 值与对象',
        description:
          '从输入类型到对象身份，用预测、实验和独立实践保护真实应用的旧状态。',
      },
      lessons: javascript.lessons.map(
        ({ id, title, prerequisites, stage, durationMinutes }) => ({
          id,
          title,
          durationMinutes,
          prerequisites: [...prerequisites],
          ...(stage === 'formal'
            ? formalLesson(id, content[id])
            : content[id]!),
        }),
      ),
    },
  ],
}
