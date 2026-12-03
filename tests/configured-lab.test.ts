import { expect, test } from 'vitest'
import { configuredExamples } from '../server/course-generation/configured-examples.ts'
import {
  configuredGraph,
  configuredLab,
  displayValue,
  labFrames,
} from '../shared/teaching/configured-lab.ts'

const calls = configuredExamples.functionCall.config
const inventory = configuredExamples.inventory.config

test('shows setup and exceptions separately from normal output', () => {
  const lab = configuredLab.parse({
    ...calls,
    scenarios: [
      {
        id: 'exceptions',
        label: '异常',
        code: ['throw new ReferenceError()', 'console.log(1)'],
        steps: [
          { line: null, label: '进入作用域', actions: [] },
          {
            line: 1,
            label: '读取失败',
            actions: [],
            exception: { name: 'ReferenceError', caught: false },
          },
        ],
      },
    ],
  })
  const [scenario] = lab.scenarios
  const frames = labFrames(lab, scenario, {})
  expect(frames[1].line).toBeNull()
  expect(frames.at(-1)).toMatchObject({
    line: 1,
    output: [],
    exception: { name: 'ReferenceError', caught: false },
  })
  scenario.steps.push({ line: 2, label: '输出', actions: [] })
  expect(configuredLab.safeParse(lab).success).toBe(false)
})

test('tracks call, binding, numeric conversion, output and the return value in independent frames', () => {
  const frames = labFrames(calls, calls.scenarios[0], {
    'unit-price': 7,
    quantity: 4,
  })
  expect(frames.map(({ line }) => line)).toEqual([null, 5, 1, 2, 3, 4, 6])
  expect(frames[1].values.get('arg-count')).toBe(4)
  expect(frames[1].values.has('count')).toBe(false)
  expect(frames[2].values.get('price')).toBe(7)
  expect(frames[2].values.get('count')).toBe(4)
  expect(frames[3].values.get('subtotal')).toBe(28)
  expect(frames[3].output).toEqual([])
  expect(frames[4].output).toEqual(['28'])
  expect(frames[5].values.has('result')).toBe(true)
  expect(frames[5].values.get('result')).toBeUndefined()
  expect(frames[6].output).toEqual(['28', 'undefined'])
  const explicit = labFrames(calls, calls.scenarios[1], { quantity: null })
  expect(displayValue(explicit[1].values.get('arg-count'))).toBe('未传入')
  expect(explicit[2].values.has('count')).toBe(true)
  expect(explicit[2].values.get('count')).toBeUndefined()
  expect(explicit[3].values.get('subtotal')).toBeNaN()
  expect(explicit[4].values.get('result')).toBeNaN()
  expect(explicit[5].output).toEqual(['NaN'])
  expect(
    labFrames(calls, calls.scenarios[1], {
      'unit-price': null,
      quantity: 1e9,
    }).at(-1)?.output,
  ).toEqual(['60'])
  expect(
    labFrames(calls, calls.scenarios[1], { quantity: 0 }).at(-1)?.output,
  ).toEqual(['0'])
})

test('reuses static and dynamic trees and applies a finite object-field update', () => {
  expect(
    configuredGraph.parse(configuredExamples.inventoryTree.graph).layout,
  ).toBe('tree')
  const purchase = labFrames(inventory, inventory.scenarios[0], {
    'delta-input': 'sale',
  })
  expect(purchase.map(({ values }) => values.get('count'))).toEqual([
    5, 5, 3, 3,
  ])
  expect(purchase[1].values.get('next')).toBe(3)
  expect(purchase[3].output).toEqual(['3'])
  expect(
    labFrames(inventory, inventory.scenarios[0], {}).at(-1)?.output,
  ).toEqual(['7'])
})

test('rejects broken references, unreachable tree nodes, unbounded controls and unknown operations', () => {
  const broken: ((data: ReturnType<typeof JSON.parse>) => void)[] = [
    (data) => data.graph.nodes.push(...data.graph.nodes, ...data.graph.nodes),
    (data) => (data.graph.edges[0].to = 'unknown'),
    (data) => {
      data.graph.layout = 'tree'
      data.graph.edges = []
    },
    (data) => (data.inputs[0].initial = 500),
    (data) => (data.scenarios[0].steps[0].line = 12),
    (data) =>
      (data.scenarios[0].steps[0].actions[0].from = {
        kind: 'node',
        id: 'price',
      }),
    (data) =>
      (data.scenarios[0].steps[0].actions[0] = {
        op: 'script',
        source: 'console.log(1)',
      }),
  ]
  for (const mutate of broken) {
    const value = JSON.parse(JSON.stringify(calls))
    mutate(value)
    expect(configuredLab.safeParse(value).success).toBe(false)
  }
  const cycle = structuredClone(configuredExamples.inventoryTree.graph)
  cycle.edges.splice(0, 1, { from: 'delta', to: 'inputs' })
  expect(configuredGraph.safeParse(cycle).success).toBe(false)
})
