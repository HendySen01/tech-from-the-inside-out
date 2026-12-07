import type { CodingTestPlan } from '../shared/teaching/coding-challenge'

export * from '../shared/javascript-limits'

export type ConsoleEntry = {
  level: 'log' | 'warn' | 'error'
  text: string
}

export type TestCaseResult =
  | { id: string; status: 'passed' }
  | {
      id: string
      status: 'failed' | 'error' | 'timed-out'
      step?: number
      expected?: string
      received?: string
      detail: string
    }

export type RunResult = {
  status: 'completed' | 'failed' | 'timed-out' | 'stopped' | 'unavailable'
  detail?: string
  elapsedMs?: number
}

export type RunnerRequest = string | { source: string; plan: CodingTestPlan }

export type RunnerMessage =
  | { type: 'ready' }
  | { type: 'output'; entry: ConsoleEntry }
  | { type: 'truncated' }
  | { type: 'case'; result: TestCaseResult }
  | { type: 'result'; result: RunResult }
