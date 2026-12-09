import { z } from 'zod/mini'

const key = z.string().check(z.regex(/^[a-z][a-z0-9-]{0,31}$/))
const label = z.string().check(z.trim(), z.minLength(1), z.maxLength(120))
const integer = z.int().check(z.gte(-1000), z.lte(1000))
const literal = z.union([integer, z.boolean(), label, z.null()])
const node = z.strictObject({
  id: key,
  label,
  kind: z.enum([
    'category',
    'argument',
    'parameter',
    'variable',
    'object',
    'function',
    'environment',
    'result',
  ]),
  initial: z.optional(literal),
})
const edge = z.strictObject({ from: key, to: key, label: z.optional(label) })
const graphShape = z.strictObject({
  layout: z.enum(['tree', 'relations']),
  nodes: z.array(node).check(z.minLength(1), z.maxLength(16)),
  edges: z.array(edge).check(z.maxLength(24)),
})
type Graph = z.infer<typeof graphShape>

const uniqueIds = (items: readonly { id: string }[]) =>
  new Set(items.map(({ id }) => id)).size === items.length

function graphIssue(graph: Graph): string | undefined {
  const ids = new Set(graph.nodes.map(({ id }) => id))
  const edges = new Set(graph.edges.map(({ from, to }) => from + '>' + to))
  if (!uniqueIds(graph.nodes) || edges.size !== graph.edges.length)
    return '图解节点或连线重复。'
  if (
    graph.edges.some(
      ({ from, to }) => !ids.has(from) || !ids.has(to) || from === to,
    )
  )
    return '连线必须连接两个不同且已定义的节点。'
  if (graph.layout === 'tree') {
    const children = new Set(graph.edges.map(({ to }) => to))
    const roots = graph.nodes.filter(({ id }) => !children.has(id))
    if (roots.length !== 1 || children.size !== graph.edges.length)
      return '树必须有一个根，每个子节点只能有一个父节点。'
    const reachable = new Set<string>()
    const visit = (id: string) => {
      if (reachable.has(id)) return
      reachable.add(id)
      graph.edges
        .filter(({ from }) => from === id)
        .forEach(({ to }) => visit(to))
    }
    visit(roots[0].id)
    if (reachable.size !== ids.size) return '树的节点必须从根可达。'
  }
}

export const configuredGraph = graphShape.check(
  z.superRefine((graph, ctx) => {
    const message = graphIssue(graph)
    if (message) ctx.addIssue({ code: 'custom', message })
  }),
)

const input = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('integer'),
    id: key,
    label,
    min: integer,
    max: integer,
    initial: integer,
    allowMissing: z.boolean(),
  }),
  z.strictObject({
    type: z.literal('select'),
    id: key,
    label,
    initial: key,
    options: z
      .array(z.strictObject({ id: key, label, value: literal }))
      .check(z.minLength(2), z.maxLength(8)),
  }),
])
const source = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('node'), id: key }),
  z.strictObject({ kind: z.literal('input'), id: key }),
  z.strictObject({ kind: z.literal('value'), value: literal }),
])
const action = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('assign'), to: key, from: source }),
  z.strictObject({
    op: z.literal('arithmetic'),
    operator: z.enum(['add', 'multiply']),
    to: key,
    left: source,
    right: source,
  }),
  z.strictObject({
    op: z.literal('log'),
    value: source,
    when: z.optional(source),
  }),
])
const step = z.strictObject({
  line: z.nullable(z.int().check(z.gte(1), z.lte(32))),
  label: z.string().check(z.trim(), z.minLength(1), z.maxLength(240)),
  focus: z.optional(z.array(key).check(z.maxLength(8))),
  path: z.optional(z.array(key).check(z.minLength(2), z.maxLength(8))),
  reveal: z.optional(z.array(key).check(z.minLength(1), z.maxLength(8))),
  actions: z.array(action).check(z.maxLength(4)),
})
const scene = z.strictObject({
  columns: z
    .array(z.array(key).check(z.minLength(1), z.maxLength(4)))
    .check(z.minLength(2), z.maxLength(3)),
  groups: z
    .array(
      z.strictObject({
        container: key,
        members: z.array(key).check(z.minLength(1), z.maxLength(2)),
      }),
    )
    .check(z.maxLength(4)),
  visibleInputs: z.array(key).check(z.maxLength(6)),
  initialNodes: z.optional(z.array(key).check(z.maxLength(16))),
})
const scenario = z.strictObject({
  id: key,
  label,
  graph: z.optional(configuredGraph),
  scene: z.optional(scene),
  code: z
    .array(z.string().check(z.maxLength(240), z.regex(/^[^\r\n]*\S[^\r\n]*$/)))
    .check(z.minLength(1), z.maxLength(32)),
  steps: z
    .array(
      z.extend(step, {
        exception: z.optional(
          z.strictObject({
            name: label,
            caught: z.boolean(),
          }),
        ),
      }),
    )
    .check(z.minLength(1), z.maxLength(24)),
  commands: z.optional(
    z
      .array(
        z.strictObject({
          id: key,
          button: label,
          step,
          before: z.optional(
            z.array(step).check(z.minLength(1), z.maxLength(4)),
          ),
        }),
      )
      .check(z.minLength(1), z.maxLength(8)),
  ),
})

const labShape = z.strictObject({
  graph: configuredGraph,
  inputs: z.array(input).check(z.maxLength(6)),
  scenarios: z.array(scenario).check(z.minLength(1), z.maxLength(4)),
  compareObservations: z.optional(z.boolean()),
})

export const configuredLab = labShape.check(
  z.superRefine((lab, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message })
    if (!uniqueIds(lab.inputs) || !uniqueIds(lab.scenarios))
      issue([], '输入或实验方案 ID 重复。')
    if (
      lab.compareObservations &&
      (lab.scenarios.length < 2 ||
        lab.scenarios.some(({ scene, commands }) => scene || commands))
    )
      issue(
        ['compareObservations'],
        '观察对照需要至少两个无追加操作的逐步实验方案。',
      )
    if (
      lab.scenarios.some(
        (item) => Boolean(item.scene) !== Boolean(lab.scenarios[0].scene),
      )
    )
      issue(['scenarios'], '同一实验须使用同一种展示模式。')
    lab.inputs.forEach((entry, index) => {
      const valid =
        entry.type === 'integer'
          ? entry.min <= entry.initial && entry.initial <= entry.max
          : uniqueIds(entry.options) &&
            entry.options.some(({ id }) => id === entry.initial)
      if (!valid) issue(['inputs', index], '输入范围、选项或默认值无效。')
    })
    const inputs = new Set(lab.inputs.map(({ id }) => id))
    const editableIntegers = new Set(
      lab.inputs.flatMap((input) =>
        input.type === 'integer' && !input.allowMissing ? [input.id] : [],
      ),
    )
    lab.scenarios.forEach(
      ({ code, steps, commands, graph = lab.graph, scene }, index) => {
        const ids = new Set(graph.nodes.map(({ id }) => id))
        const edges = new Set(
          graph.edges.map(({ from, to }) => from + '>' + to),
        )
        if (scene) {
          const roots = scene.columns.flat()
          const placed = [
            ...roots,
            ...scene.groups.flatMap(({ members }) => members),
          ]
          if (
            !commands ||
            graph.layout !== 'relations' ||
            placed.length !== ids.size ||
            new Set(placed).size !== ids.size ||
            placed.some((id) => !ids.has(id)) ||
            new Set(scene.groups.map(({ container }) => container)).size !==
              scene.groups.length ||
            scene.groups.some(
              ({ container, members }) =>
                !roots.includes(container) ||
                members.some((id) => !edges.has(container + '>' + id)),
            ) ||
            scene.visibleInputs.some((id) => !editableIntegers.has(id)) ||
            scene.initialNodes?.some((id) => !ids.has(id)) ||
            new Set(scene.visibleInputs).size !== scene.visibleInputs.length
          )
            issue(
              ['scenarios', index, 'scene'],
              '图形位置、容器、绑定或输入引用无效。',
            )
          for (const [lineIndex, line] of code.entries()) {
            for (const [, id] of line.matchAll(codeInputPattern))
              if (!scene.visibleInputs.includes(id))
                issue(
                  ['scenarios', index, 'code', lineIndex],
                  '代码只能引用此方案可见且必填的整数输入。',
                )
          }
        }
        const initialized = new Set(
          graph.nodes
            .filter(({ initial }) => initial !== undefined)
            .map(({ id }) => id),
        )
        const validateStep = (
          step: z.infer<typeof scenario>['steps'][number],
          initialized: Set<string>,
          path: (string | number)[],
        ) => {
          if (
            (step.line !== null && step.line > code.length) ||
            step.focus?.some((id) => !ids.has(id)) ||
            step.reveal?.some((id) => !scene?.initialNodes || !ids.has(id)) ||
            step.path?.some(
              (id, index, path) =>
                !ids.has(id) ||
                (index > 0 && !edges.has(path[index - 1] + '>' + id)),
            )
          )
            issue(path, '步骤引用了不存在的源码行或节点。')
          for (const action of step.actions) {
            const sources =
              action.op === 'log'
                ? action.when
                  ? [action.value, action.when]
                  : [action.value]
                : action.op === 'assign'
                  ? [action.from]
                  : [action.left, action.right]
            if (
              sources.some((source) =>
                source.kind === 'node'
                  ? !initialized.has(source.id)
                  : source.kind === 'input' && !inputs.has(source.id),
              )
            )
              issue(path, '操作读取了未知输入或尚未初始化的节点。')
            if (action.op !== 'log') {
              if (ids.has(action.to)) initialized.add(action.to)
              else issue(path, '操作写入了未知节点。')
            }
          }
        }
        steps.forEach((step, stepIndex) => {
          const path = ['scenarios', index, 'steps', stepIndex]
          if (
            step.exception?.caught === false &&
            (stepIndex !== steps.length - 1 || commands)
          )
            issue(path, '未捕获异常须结束当前轨迹。')
          validateStep(step, initialized, path)
        })
        if (commands && !uniqueIds(commands))
          issue(['scenarios', index, 'commands'], '操作 ID 重复。')
        if (!scene && commands && commands.length > 4)
          issue(['scenarios', index, 'commands'], '简易实验最多定义 4 个操作。')
        commands?.forEach(({ before, step }, commandIndex) => {
          const path = ['scenarios', index, 'commands', commandIndex]
          const available = new Set(initialized)
          if (before && !scene) issue(path, '逐步调用需要图形方案。')
          before?.forEach((phase, phaseIndex) =>
            validateStep(phase, available, [...path, 'before', phaseIndex]),
          )
          validateStep(step, available, [...path, 'step'])
        })
      },
    )
  }),
)

export type ConfiguredGraph = z.infer<typeof configuredGraph>
export type ConfiguredLab = z.infer<typeof configuredLab>
export type LabScenario = ConfiguredLab['scenarios'][number]
export const maxLabCommands = 24
export const maxInteractiveCommands = 128
type Value = Exclude<z.infer<typeof literal>, null> | undefined
const missingInput = Symbol('missing-input')
type NodeValue = Value | typeof missingInput
type InputValues = Readonly<Record<string, string | number | null>>
export type LabFrame = {
  line: number | null
  label: string
  values: ReadonlyMap<string, NodeValue>
  output: readonly string[]
  focus: readonly string[]
  path?: readonly string[]
  command?: { button: string; number: number; result: readonly string[] }
  visible?: ReadonlySet<string>
  exception?: ConfiguredLab['scenarios'][number]['steps'][number]['exception']
}

export const initialNodeValues = (graph: ConfiguredGraph) =>
  new Map(
    graph.nodes.flatMap(({ id, initial }) =>
      initial === undefined ? [] : [[id, initial ?? undefined] as const],
    ),
  )

export function displayValue(value: NodeValue): string {
  if (value === missingInput) return '未传入'
  return typeof value === 'string' ? JSON.stringify(value) : String(value)
}

const received = (value: NodeValue): Value =>
  value === missingInput ? undefined : value

export function labFrames(
  lab: ConfiguredLab,
  scenario: ConfiguredLab['scenarios'][number],
  choices: InputValues,
  commandIds: readonly string[] = [],
): LabFrame[] {
  const inputs = new Map(
    lab.inputs.map((entry): [string, NodeValue] => {
      const choice = Object.hasOwn(choices, entry.id)
        ? choices[entry.id]
        : entry.initial
      if (entry.type === 'select') {
        const option =
          entry.options.find(({ id }) => id === choice) ??
          entry.options.find(({ id }) => id === entry.initial)
        return [entry.id, option?.value ?? undefined]
      }
      if (choice === null && entry.allowMissing) return [entry.id, missingInput]
      const value =
        typeof choice === 'number' &&
        Number.isInteger(choice) &&
        choice >= entry.min &&
        choice <= entry.max
          ? choice
          : entry.initial
      return [entry.id, value]
    }),
  )
  const graph = scenario.graph ?? lab.graph
  const values = new Map<string, NodeValue>(initialNodeValues(graph))
  const argumentNodes = new Set(
    graph.nodes.filter(({ kind }) => kind === 'argument').map(({ id }) => id),
  )
  const output: string[] = []
  const visible =
    scenario.scene?.initialNodes && new Set(scenario.scene.initialNodes)
  const read = (operand: z.infer<typeof source>): NodeValue => {
    if (operand.kind === 'value') return operand.value ?? undefined
    return (operand.kind === 'input' ? inputs : values).get(operand.id)
  }
  const frames: LabFrame[] = [
    {
      line: null,
      label: '准备就绪。可以先改输入或预测结果。',
      values: new Map(values),
      output: [],
      focus: [],
      ...(visible && { visible: new Set(visible) }),
    },
  ]
  const limit = scenario.scene ? maxInteractiveCommands : maxLabCommands
  const commandSteps = commandIds.slice(0, limit).flatMap((id, index) => {
    const command = scenario.commands?.find((entry) => entry.id === id)
    return command
      ? [
          ...(command.before ?? []),
          {
            ...command.step,
            ...(scenario.scene && {
              completedCommand: { button: command.button, number: index + 1 },
            }),
          },
        ]
      : []
  })
  const steps: (LabScenario['steps'][number] & {
    completedCommand?: { button: string; number: number }
  })[] = [...scenario.steps, ...commandSteps]
  let commandOutputStart = 0
  let stepNumber = 0
  for (const {
    line,
    label,
    actions,
    focus = [],
    path,
    reveal,
    exception,
    completedCommand,
  } of steps) {
    const active = new Set([...focus, ...(path ?? [])])
    reveal?.forEach((id) => visible?.add(id))
    for (const action of actions) {
      if (action.op === 'log') {
        if (!action.when || read(action.when) === true)
          output.push(displayValue(received(read(action.value))))
        continue
      }
      active.add(action.to)
      if (action.op === 'assign') {
        const value = read(action.from)
        values.set(
          action.to,
          argumentNodes.has(action.to) ? value : received(value),
        )
        continue
      }
      const left = Number(received(read(action.left)))
      const right = Number(received(read(action.right)))
      values.set(
        action.to,
        action.operator === 'add' ? left + right : left * right,
      )
    }
    frames.push({
      line,
      label,
      values: new Map(values),
      output: [...output],
      focus: [...active],
      ...(visible && { visible: new Set(visible) }),
      ...(path && { path }),
      ...(completedCommand && {
        command: {
          ...completedCommand,
          result: output.slice(commandOutputStart),
        },
      }),
      ...(exception && { exception }),
    })
    stepNumber += 1
    if (completedCommand || stepNumber <= scenario.steps.length)
      commandOutputStart = output.length
  }
  return frames
}

const codeInputPattern = /\{\{([a-z][a-z0-9-]{0,31})\}\}/g

export function labCode(
  lab: ConfiguredLab,
  scenario: LabScenario,
  choices: InputValues,
) {
  if (!scenario.scene) return scenario.code
  return scenario.code.map((line) =>
    line.replace(codeInputPattern, (_, id: string) => {
      const entry = lab.inputs.find((input) => input.id === id)
      if (entry?.type !== 'integer') return ''
      const value = choices[id]
      return String(
        typeof value === 'number' &&
          Number.isInteger(value) &&
          value >= entry.min &&
          value <= entry.max
          ? value
          : entry.initial,
      )
    }),
  )
}
