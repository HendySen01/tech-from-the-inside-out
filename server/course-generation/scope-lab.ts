import { z } from 'zod'
import type { ConfiguredLab } from '../../shared/teaching/configured-lab.ts'

const label = z.string().trim().min(1).max(100)
export const scopeLab = z.strictObject({
  lookupTitle: label,
  lookupPrompt: z.string().trim().min(1).max(300),
  comparisonTitle: label,
  comparisonPrompt: z.string().trim().min(1).max(300),
})

const scenarios: ConfiguredLab['scenarios'] = [
  {
    id: 'defined-outside',
    label: '在块外定义 read',
    code: [
      'const value = 1',
      'function read() { return value }',
      '{',
      '  const value = 2',
      '  console.log(read())',
      '}',
    ],
    steps: [
      {
        line: 5,
        label: '从块内调用 read。观察调用位置。',
        focus: ['block'],
        actions: [],
      },
      {
        line: 2,
        label: '从 read 的函数作用域查找 value，这里没有该绑定。',
        focus: ['read'],
        actions: [],
      },
      {
        line: 2,
        label: '函数定义在脚本中，沿外层关系找到脚本中的 value。',
        focus: ['script'],
        actions: [],
      },
      {
        line: 5,
        label: '回到调用处，打印函数返回的值。',
        actions: [{ op: 'log', value: { kind: 'node', id: 'script' } }],
      },
    ],
  },
  {
    id: 'defined-inside',
    label: '在块内定义 read',
    code: [
      'const value = 1',
      '{',
      '  const value = 2',
      '  function read() { return value }',
      '  console.log(read())',
      '}',
    ],
    steps: [
      { line: 5, label: '调用位置仍在块内。', focus: ['block'], actions: [] },
      {
        line: 4,
        label: '先在 read 内查找，这里没有 value。',
        focus: ['read'],
        actions: [],
      },
      {
        line: 4,
        label: '定义现在位于块内。匹配块中的 value 后停止查找。',
        focus: ['block'],
        actions: [],
      },
      {
        line: 5,
        label: '回到原调用处，打印函数返回的值。',
        actions: [{ op: 'log', value: { kind: 'node', id: 'block' } }],
      },
    ],
  },
]

export function materializeScopeLab(data: z.infer<typeof scopeLab>) {
  const config: ConfiguredLab = {
    graph: {
      layout: 'relations',
      nodes: [
        { id: 'read', label: 'read 函数作用域 · 无 value', kind: 'category' },
        {
          id: 'block',
          label: '块级作用域 · value',
          kind: 'variable',
          initial: 2,
        },
        {
          id: 'script',
          label: '脚本作用域 · value',
          kind: 'variable',
          initial: 1,
        },
      ],
      edges: [{ from: 'block', to: 'script', label: '块的外层' }],
    },
    inputs: [],
    scenarios,
  }
  return {
    observations: [
      {
        stage: 'experiment' as const,
        block: {
          type: 'experiment',
          runner: 'step-simulation',
          title: data.lookupTitle,
          prompt: data.lookupPrompt,
          modes: ['lexical-scope'],
        },
      },
      {
        stage: 'experiment' as const,
        block: {
          type: 'configured-lab',
          runner: 'state-steps',
          title: data.comparisonTitle,
          prompt: data.comparisonPrompt,
          config,
        },
      },
    ],
    capabilityGaps: [],
  }
}
