import { officialUrl, type KnowledgeProvider } from './knowledge-provider.ts'
import { technicalReferences, type GenerationLesson } from './catalog.ts'

export function mockKnowledge(target: GenerationLesson): KnowledgeProvider {
  const pages = new Map(
    technicalReferences(target).flatMap(({ name, url, scope }) => {
      try {
        return [[officialUrl(url), { title: name, content: scope }] as const]
      } catch {
        return []
      }
    }),
  )
  return {
    source: 'mock',
    async search(query, signal, record) {
      signal.throwIfAborted()
      const site = query.split(' ')[0].slice(5)
      const results = [...pages]
        .filter(([url]) => new URL(url).hostname === site)
        .map(([url, { title }]) => ({
          url,
          title,
          rerank_score: 2,
          authority: 4,
        }))
      await record({
        tool: 'search',
        status: results.length ? 'succeeded' : 'empty',
        elapsedMs: 0,
        estimatedCny: 0,
      })
      return results
    },
    async page(input, signal, record) {
      signal.throwIfAborted()
      const page = pages.get(officialUrl(input))
      await record({
        tool: 'fetch',
        status: page ? 'succeeded' : 'failed',
        elapsedMs: 0,
        estimatedCny: 0,
        error: page ? undefined : 'offline-fixture-unavailable',
      })
      if (!page) throw new Error('当前链接暂无离线夹具。')
      return page
    },
  }
}
