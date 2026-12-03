import { z } from 'zod/mini'
import {
  labFrames,
  maxInteractiveCommands,
  type ConfiguredLab,
} from '../../shared/teaching/configured-lab'

const exploration = z.strictObject({
  scenario: z.string(),
  choices: z.record(z.string(), z.number()),
  commands: z.array(z.string()).check(z.maxLength(maxInteractiveCommands)),
  cursor: z.int().check(z.nonnegative()),
  stepping: z.boolean(),
})
export type Exploration = z.infer<typeof exploration>

export function startExploration(lab: ConfiguredLab): Exploration {
  const first = lab.scenarios[0]
  return {
    scenario: first.id,
    choices: {},
    commands: [],
    cursor: first.steps.length,
    stepping: false,
  }
}

export function restoreExploration(lab: ConfiguredLab, stored: string | null) {
  if (!stored || stored.length > 12_000) return
  let value: unknown
  try {
    value = JSON.parse(stored)
  } catch {
    return
  }
  const parsed = exploration.safeParse(value)
  if (!parsed.success) return
  const state = parsed.data
  const scenario = lab.scenarios.find(({ id }) => id === state.scenario)
  if (
    !scenario?.scene ||
    state.commands.some(
      (id) => !scenario.commands?.some((command) => command.id === id),
    )
  )
    return
  if (
    Object.entries(state.choices).some(
      ([id, value]) =>
        !lab.inputs.some(
          (input) =>
            input.id === id &&
            input.type === 'integer' &&
            Number.isInteger(value) &&
            value >= input.min &&
            value <= input.max,
        ),
    )
  )
    return
  const frames = labFrames(lab, scenario, state.choices, state.commands)
  if (state.cursor >= frames.length) return
  if (state.commands.length && state.cursor <= scenario.steps.length) return
  if (
    state.commands.length > 1 &&
    frames.slice(state.cursor + 1).filter((frame) => frame.command).length > 1
  )
    return
  return state
}
