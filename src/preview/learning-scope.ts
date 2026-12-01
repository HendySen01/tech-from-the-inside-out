import { inject, provide, type InjectionKey } from 'vue'

function learningScope(userId?: string) {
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

export function provideLearningScope(userId?: string) {
  const scope = learningScope(userId)
  provide(scopeKey, scope)
  return scope
}

export function useLearningScope() {
  return inject(scopeKey, learningScope())
}
