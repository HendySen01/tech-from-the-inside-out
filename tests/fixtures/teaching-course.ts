import type { TeachingCourse } from '../../shared/teaching/schema.ts'

// A separate course fixture with a different language and block mix.
export const pythonFixture: TeachingCourse = {
  schemaVersion: 1,
  course: { id: 'python-test', title: 'Python', version: 3 },
  modules: [
    {
      id: 'mappings',
      title: '映射',
      introduction: {
        label: 'PYTHON · 映射',
        heading: '使用字典关联键和值',
        description: '微型渲染测试。',
      },
      lessons: [
        {
          id: 'lookup',
          title: '按键读取',
          prerequisites: [],
          objectives: ['解释如何用键读取对应的值。'],
          blocks: [
            {
              type: 'explanation',
              id: 'lookup-rule',
              paragraphs: [
                [
                  {
                    kind: 'text',
                    text: '<strong>键和值</strong>组成一条记录。',
                  },
                ],
              ],
            },
            {
              type: 'code',
              id: 'lookup-code',
              sample: {
                language: 'python',
                source: "print({'name': 'Lab'}['name'])\n# <script> 示例",
              },
            },
            {
              type: 'analysis',
              id: 'lookup-analysis',
              disclosure: {
                label: '为什么得到 Lab？',
                body: [{ kind: 'text', text: '表达式按 name 查找对应的值。' }],
              },
            },
            {
              type: 'summary',
              id: 'lookup-summary',
              title: '回顾',
              points: [[{ kind: 'text', text: '键用于查找。' }]],
            },
          ],
        },
      ],
    },
  ],
}
