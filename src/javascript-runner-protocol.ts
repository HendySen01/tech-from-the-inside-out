export const javascriptSourceLimit = 16_384
export const javascriptExecutionLimit = 2_000
export const javascriptOutputLimit = 100
export const javascriptLineLimit = 512

export type ConsoleEntry = {
  level: 'log' | 'warn' | 'error'
  text: string
}

export type RunResult = {
  status: 'completed' | 'failed' | 'timed-out' | 'stopped' | 'unavailable'
  detail?: string
}

export type RunnerMessage =
  | { type: 'ready' }
  | { type: 'output'; entry: ConsoleEntry }
  | { type: 'truncated' }
  | { type: 'result'; result: RunResult }
