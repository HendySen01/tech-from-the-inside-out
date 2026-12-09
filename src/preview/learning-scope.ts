import { inject, provide, type InjectionKey } from 'vue'
import { useLearningSync, type LearningSync } from '../learning/sync'

function learningScope(userId?: string): {
  pageUrl: (page: string) => string
  storageKey: (key: string) => string
  sync?: LearningSync
  transient?: boolean
  feedbackHeaders?: () => HeadersInit
  feedbackUrl?: (query: URLSearchParams) => string
  lessonUrl: (id: string) => string
} {
  const base = userId ? '/workspace' : '/preview'
  const namespace = userId
    ? `inside-out.workspace.${encodeURIComponent(userId)}`
    : 'inside-out.preview'
  return {
    pageUrl: (page: string) => `${base}/${page}`,
    storageKey: (key: string) => `${namespace}.${key}`,
    lessonUrl: (id: string) => '#' + id,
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

export function providePublishedLessonLinks(lessonId: string) {
  const scope = useLearningScope()
  provide(scopeKey, {
    ...scope,
    lessonUrl: (id) =>
      id === lessonId ? scope.lessonUrl(id) : scope.pageUrl('classroom#' + id),
  })
  return scope
}

export function provideDraftLearningScope(
  feedbackHeaders?: () => HeadersInit,
  feedbackUrl?: (query: URLSearchParams) => string,
  storageKey?: (key: string) => string,
  lessonUrl?: (id: string) => string,
) {
  const parent = useLearningScope()
  provide(scopeKey, {
    ...learningScope(),
    sync: parent.sync,
    transient: !storageKey,
    ...(storageKey && { storageKey }),
    ...(lessonUrl && { lessonUrl }),
    feedbackHeaders,
    feedbackUrl,
  })
}

export function draftStorageKey(
  authorId: string,
  lessonId: string,
  revision: string | number | undefined,
  key: string,
) {
  return [
    'inside-out.studio',
    encodeURIComponent(authorId),
    lessonId,
    revision,
    key,
  ].join('.')
}

export function draftClassroomUrl(lessonId: string, revision: number) {
  return (
    '/workspace/classroom?' +
    new URLSearchParams({ draft: lessonId, revision: String(revision) })
  )
}
