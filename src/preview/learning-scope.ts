import { inject, provide, type InjectionKey } from 'vue'
import { useLearningSync, type LearningSync } from '../learning/sync'

function learningScope(userId?: string): {
  pageUrl: (page: string) => string
  storageKey: (key: string) => string
  sync?: LearningSync
  transient?: boolean
  feedbackHeaders?: () => HeadersInit
} {
  const base = userId ? '/workspace' : '/preview'
  const namespace = userId
    ? `inside-out.workspace.${encodeURIComponent(userId)}`
    : 'inside-out.preview'
  return {
    pageUrl: (page: string) => `${base}/${page}`,
    storageKey: (key: string) => `${namespace}.${key}`,
  }
}

const scopeKey: InjectionKey<ReturnType<typeof learningScope>> =
  Symbol('learning scope')

export function provideLearningScope(
  userId?: string,
  onSessionChanged = () => {},
) {
  const scope = learningScope(userId)
  if (userId)
    scope.sync = useLearningSync(
      userId,
      scope.storageKey('pending-learning.v1'),
      onSessionChanged,
    )
  provide(scopeKey, scope)
  return scope
}

export function useLearningScope() {
  return inject(scopeKey, learningScope())
}

export function provideDraftLearningScope(feedbackHeaders?: () => HeadersInit) {
  provide(scopeKey, { ...learningScope(), transient: true, feedbackHeaders })
}
