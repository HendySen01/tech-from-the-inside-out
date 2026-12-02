import lab from '../../shared/teaching/examples/lesson-09-lab.json' with { type: 'json' }
import { selectLesson } from './catalog.ts'
import { assembledParts } from './modular-protocol.ts'

const text = (text: string) => [{ kind: 'text', text }]
const sample = {
  language: 'javascript',
  source:
    'function totalPrice(price, count) {\n  return price * count\n}\nconst total = totalPrice(10 + 2, 3)\nconsole.log(total)',
}
const question = {
  correctFeedback: '先求出实参，再把值绑定给相应形参。',
  hint: '分开观察传入值、函数体和调用处。',
  analysis: {
    label: '查看推理',
    body: text('10 + 2 先求得 12，count 接收 3，乘积 36 返回到调用处。'),
  },
}
const { runner, title, prompt, config } = lab
const experiment = { type: lab.type, runner, title, prompt, config }

export const lessonNineParts = {
  plan: {
    additionalObjectives: [
      '按顺序追踪实参表达式求值和形参绑定。',
      '推演省略数量时的调用结果。',
    ],
    priorKnowledge: ['能阅读变量赋值，并观察 console.log 的输出。'],
    durationMinutes: 30,
    scenario:
      '购物车计算小计。先观察实参求值及按位置绑定，再对照只打印、显式返回和省略数量。',
  },
  body: {
    opening: [
      {
        stage: 'understand',
        block: {
          type: 'explanation',
          title: '这次调用会给购物车留下什么？',
          paragraphs: [
            text(
              '价格由 10 + 2 得出，数量是 3。先写出两个形参会收到的值，再预测 total 与控制台会显示什么。',
            ),
          ],
        },
      },
      {
        stage: 'understand',
        block: { type: 'code', title: '跟踪一次小计计算', sample },
      },
    ],
    explanation: [
      {
        stage: 'explain',
        block: {
          type: 'explanation',
          title: '调用结果怎样回到变量',
          paragraphs: [
            text(
              '调用先求值实参，再按位置给形参绑定。return 把乘积交给调用处。函数体只有打印且执行到末尾时，调用本身求值为 undefined。',
            ),
          ],
        },
      },
    ],
    summary: [
      {
        stage: 'review',
        block: {
          type: 'summary',
          title: '追踪调用的三处值',
          points: [
            text('分别标出实参求值结果、形参绑定和调用处得到的值。'),
            text('控制台记录与函数调用返回值分开观察。'),
          ],
        },
      },
    ],
  },
  lab: {
    observations: [{ stage: 'experiment', block: experiment }],
    capabilityGaps: [],
  },
  assessment: {
    prediction: [
      {
        stage: 'predict',
        correctOptionIndex: 1,
        objectiveIndices: [0, 1],
        block: {
          type: 'prediction',
          ...question,
          sample,
          title: '预测绑定和返回',
          question: 'price、count 和 total 分别是什么？',
          options: [
            { label: '10、2、20' },
            { label: '12、3、36' },
            { label: '12、3、undefined' },
          ],
        },
      },
    ],
    practice: [
      {
        stage: 'build',
        objectiveIndices: [0, 1, 2],
        block: {
          type: 'practice',
          title: '独立改写购物车计算',
          prompt: text(
            '调用 totalPrice(6 + 2)，写下两个形参和返回值。再补上数量 0，比较结果。把 return 替换成 console.log，分别记录日志与调用结果。',
          ),
          responseLabel: '我的推演',
          sample,
          analysis: {
            label: '查看参考推演',
            body: text(
              'price 为 8，缺参时 count 为 undefined，乘积为 NaN。传入 0 后返回 0。改为打印后，函数先打印 0，调用处收到 undefined。',
            ),
          },
        },
      },
    ],
    review: [
      {
        stage: 'review',
        correctOptionIndex: 0,
        objectiveIndices: [2],
        block: {
          type: 'quiz',
          title: '核对省略数量的结果',
          question: 'totalPrice(12) 中 count 是什么，返回值是什么？',
          options: [
            { label: 'undefined、NaN' },
            { label: '0、0' },
            { label: 'undefined、undefined' },
          ],
          correctFeedback: '缺失实参使 count 为 undefined，乘法得到 NaN。',
          hint: '跟踪 count 进入乘法表达式后的值。',
          analysis: {
            label: '查看推理',
            body: text(
              '形参未收到数量值。乘法中的数字转换使 undefined 变成 NaN，最终返回 NaN。',
            ),
          },
        },
      },
    ],
  },
} satisfies Parameters<typeof assembledParts>[0]

export const lessonNineOutput = () =>
  assembledParts(lessonNineParts, selectLesson('javascript', '09'))
