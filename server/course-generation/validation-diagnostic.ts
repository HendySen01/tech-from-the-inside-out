import { ZodError } from 'zod'

export function validationFailure(error: unknown) {
  if (error instanceof ZodError) {
    const issues = error.issues.slice(0, 8).map((issue) => {
      const path = issue.path.map(String).join('.').slice(0, 110) || '根对象'
      const message =
        issue.code === 'too_big'
          ? `超过上限 ${String(issue.maximum)}`
          : issue.code === 'too_small'
            ? `低于下限 ${String(issue.minimum)}`
            : issue.code === 'invalid_type'
              ? `字段缺失或类型不符，预期 ${issue.expected}`
              : issue.code === 'unrecognized_keys'
                ? '包含未定义字段'
                : issue.message.slice(0, 120)
      return `${path} · ${message} (${issue.code})`
    })
    return {
      validation: 'schema-error' as const,
      diagnostic: issues.join('\n').slice(0, 1500),
    }
  }
  if (error instanceof SyntaxError) {
    const position = /(?:at position \d+|at line \d+ column \d+)/.exec(
      error.message,
    )?.[0]
    return {
      validation: 'json-error' as const,
      diagnostic: `JSON 格式无效${position ? ` (${position})` : ''}。`,
    }
  }
  return {
    validation: 'rules-error' as const,
    diagnostic:
      error instanceof Error
        ? error.message.slice(0, 360)
        : '未通过模块规则校验。',
  }
}
