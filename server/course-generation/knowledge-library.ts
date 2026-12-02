import { and, desc, eq, gte, sql } from 'drizzle-orm'
import { z } from 'zod'
import {
  studioLessonSources,
  studioRetrievals,
  studioSources,
} from '../db/studio-schema.ts'
import type { TransactionalDatabase } from '../db/transactional.ts'
import { technicalReferences, type GenerationLesson } from './catalog.ts'
import {
  extractEvidence,
  fingerprint,
  officialUrl,
  selectOfficial,
  type KnowledgeProvider,
  type ToolReceipt,
} from './knowledge-provider.ts'
import type { Evidence } from '../../shared/studio-references.ts'

export const knowledgeSettings = z.strictObject({
  mode: z.enum(['off', 'auto', 'refresh']).default('auto'),
  searches: z.number().int().min(0).max(2).default(1),
  fetches: z.number().int().min(0).max(4).default(2),
  documents: z.number().int().min(1).max(4).default(3),
  contextBytes: z.number().int().min(500).max(6000).default(3000),
})
export type KnowledgeSettings = z.infer<typeof knowledgeSettings>
export const knowledgeAction = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('source-add'), url: z.string().max(2048) }),
  z.strictObject({
    kind: z.literal('source-review'),
    id: z.uuid(),
    excerpt: z.string().trim().min(16).max(720).optional(),
  }),
  z.strictObject({
    kind: z.literal('source-select'),
    id: z.uuid(),
    selected: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('source-refresh'), id: z.uuid() }),
  z.strictObject({
    kind: z.literal('source-search'),
    settings: knowledgeSettings,
  }),
])
export type KnowledgeAction = z.infer<typeof knowledgeAction>

const day = 86_400_000
const jsSites = ['tc39.es', 'developer.mozilla.org']
function lessonTerms(target: GenerationLesson) {
  const topic = target.title + ' ' + target.objective
  const english = [
    [/箭头函数/, 'ArrowFunction FunctionDeclaration FunctionExpression'],
    [/参数|返回值/, 'arguments parameters return'],
    [/作用域|闭包|提升/, 'lexical scope environment closure'],
    [/对象|拷贝|引用/, 'objects reference properties'],
    [/异步|事件循环|Promise/, 'promise event loop'],
  ] as const
  return ['JavaScript', english.find(([test]) => test.test(topic))?.[1], topic]
    .filter(Boolean)
    .join(' ')
}

function queries(target: GenerationLesson) {
  const terms = lessonTerms(target).replace(/[^\p{L}\p{N}\s]/gu, ' ')
  return [
    'site:tc39.es OR site:developer.mozilla.org',
    'site:developer.mozilla.org',
  ].map(
    (sites) =>
      sites + ' ' + [...terms].slice(0, 128 - sites.length - 1).join(''),
  )
}

export function knowledgeLibrary(
  db: TransactionalDatabase,
  target: GenerationLesson,
  actor: string,
) {
  const lesson = target.id
  const ttl = /构建|工程|工具/.test(target.module) ? 7 * day : 90 * day
  const linked = () =>
    db
      .select({
        source: studioSources,
        selected: studioLessonSources.selected,
      })
      .from(studioLessonSources)
      .innerJoin(
        studioSources,
        eq(studioSources.id, studioLessonSources.sourceId),
      )
      .where(eq(studioLessonSources.lesson, lesson))
      .orderBy(desc(studioSources.fetchedAt))
      .limit(100)
  const link = async (id: string, selected = true) => {
    await db
      .insert(studioLessonSources)
      .values({ lesson, sourceId: id, selected: Number(selected) })
      .onConflictDoNothing()
  }
  const get = async (id: string) => {
    const [source] = await db
      .select()
      .from(studioSources)
      .where(eq(studioSources.id, id))
      .limit(1)
    if (!source) throw new Error('资料不存在。')
    return source
  }
  const record =
    (provider: KnowledgeProvider, query?: string) =>
    async (receipt: ToolReceipt) => {
      await db
        .insert(studioRetrievals)
        .values({ lesson, provider: provider.source, query, receipt })
    }
  const current = async (url: string, provider: KnowledgeProvider) => {
    const [source] = await db
      .select()
      .from(studioSources)
      .where(
        and(
          eq(studioSources.url, url),
          eq(studioSources.provider, provider.source),
        ),
      )
      .orderBy(desc(studioSources.fetchedAt))
      .limit(1)
    return source
  }
  const fresh = (date: Date | null) =>
    Boolean(date && Date.now() - date.getTime() < ttl)
  async function fetchSource(
    input: string,
    provider: KnowledgeProvider,
    signal: AbortSignal,
    force: boolean,
  ) {
    const url = officialUrl(input)
    const cached = await current(url, provider)
    if (!force && cached && fresh(cached.fetchedAt)) {
      await link(cached.id)
      return true
    }
    const { title, content } = await provider.page(
      url,
      signal,
      record(provider),
    )
    signal.throwIfAborted()
    const excerpt = extractEvidence(content, lessonTerms(target))
    if (!excerpt) throw new Error('网页没有可用的技术摘录。')
    const fetchedAt = new Date()
    const [row] = await db
      .insert(studioSources)
      .values({
        url,
        fingerprint: fingerprint(content),
        provider: provider.source,
        title:
          title.replace(/\s+/g, ' ').trim().slice(0, 240) ||
          new URL(url).hostname,
        excerpt,
        fetchedAt,
      })
      .onConflictDoUpdate({
        target: [
          studioSources.url,
          studioSources.provider,
          studioSources.fingerprint,
        ],
        set: { fetchedAt },
      })
      .returning({ id: studioSources.id })
    await link(row.id)
    return false
  }

  async function prepare(
    settings: KnowledgeSettings,
    provider: KnowledgeProvider,
    signal: AbortSignal,
  ) {
    const existing = await linked()
    const approved = existing.filter(
      ({ source, selected }) =>
        selected && source.reviewedAt && source.provider === provider.source,
    )
    const active = existing.filter(
      ({ source, selected }) =>
        selected &&
        source.provider === provider.source &&
        fresh(source.fetchedAt),
    )
    const excluded = new Set(
      existing
        .filter(({ selected }) => !selected)
        .map(({ source }) => source.url),
    )
    const warnings: string[] = []
    let hits = active.length
    let misses = 0
    if (
      settings.mode !== 'off' &&
      (settings.mode === 'refresh' || active.length === 0)
    ) {
      const force = settings.mode === 'refresh'
      const candidates = new Set<string>()
      if (!force) {
        for (const { url } of technicalReferences(target)) {
          let canonical
          try {
            canonical = officialUrl(url)
          } catch {
            continue
          }
          const item = await current(canonical, provider)
          if (item && fresh(item.fetchedAt) && !excluded.has(canonical)) {
            await link(item.id)
            hits++
          }
        }
      }
      if (force || !hits) {
        for (const query of queries(target).slice(0, settings.searches)) {
          signal.throwIfAborted()
          if (!force) {
            const [recent] = await db
              .select({ id: studioRetrievals.id })
              .from(studioRetrievals)
              .where(
                and(
                  eq(studioRetrievals.lesson, lesson),
                  eq(studioRetrievals.provider, provider.source),
                  eq(studioRetrievals.query, query),
                  gte(studioRetrievals.createdAt, new Date(Date.now() - day)),
                  sql`${studioRetrievals.receipt}->>'status' in ('succeeded', 'empty')`,
                ),
              )
              .limit(1)
            if (recent) continue
          }
          try {
            for (const url of selectOfficial(
              await provider.search(query, signal, record(provider, query)),
            ))
              if (!excluded.has(url) && jsSites.includes(new URL(url).hostname))
                candidates.add(url)
          } catch {
            warnings.push('检索失败，使用已有审核资料。')
          }
        }
        let fetched = 0
        for (const url of candidates) {
          signal.throwIfAborted()
          if (fetched >= settings.fetches) break
          try {
            const hit = await fetchSource(url, provider, signal, force)
            if (hit) hits++
            else {
              misses++
              fetched++
            }
          } catch {
            misses++
            fetched++
            warnings.push('抓取失败，使用已有审核资料。')
          }
        }
      }
    }
    signal.throwIfAborted()
    let remaining = settings.contextBytes
    const urls = new Set<string>()
    const evidence: Evidence[] = []
    const sources = hits || misses ? await linked() : approved
    for (const { source, selected } of sources) {
      if (evidence.length >= settings.documents) break
      if (
        !selected ||
        !source.reviewedAt ||
        !source.fetchedAt ||
        source.provider !== provider.source ||
        !source.excerpt ||
        urls.has(source.url)
      )
        continue
      const {
        id,
        url,
        title,
        excerpt,
        fingerprint,
        fetchedAt,
        provider: origin,
      } = source
      const item = {
        id,
        url,
        title,
        excerpt,
        fingerprint,
        fetchedAt: fetchedAt.toISOString(),
        provider: origin,
      }
      const bytes = Buffer.byteLength(JSON.stringify(item)) + 1
      if (bytes > remaining) continue
      remaining -= bytes
      urls.add(url)
      evidence.push(item)
    }
    return { evidence, hits, misses, warnings: [...new Set(warnings)] }
  }

  return {
    prepare,
    async view() {
      const library = await db
        .select()
        .from(studioSources)
        .orderBy(desc(studioSources.fetchedAt))
        .limit(100)
      const sources = await linked()
      const related = new Map(
        sources.map(({ source, selected }) => [source.id, Boolean(selected)]),
      )
      const present = (source: typeof studioSources.$inferSelect) => ({
        id: source.id,
        url: source.url,
        provider: source.provider,
        title: source.title,
        excerpt: source.excerpt,
        fingerprint: source.fingerprint,
        fetchedAt: source.fetchedAt,
        reviewedAt: source.reviewedAt,
        selected: related.get(source.id) ?? false,
        linked: related.has(source.id),
        stale: !fresh(source.fetchedAt),
      })
      const ids = new Set(sources.map(({ source }) => source.id))
      const retrievals = await db
        .select()
        .from(studioRetrievals)
        .where(eq(studioRetrievals.lesson, lesson))
        .orderBy(desc(studioRetrievals.createdAt))
        .limit(100)
      const [totals] = await db
        .select({
          calls: sql<number>`(count(*) filter (where ${studioRetrievals.receipt}->>'dispatched' is distinct from 'false'))::double precision`,
          knownCny: sql<number>`coalesce(sum((${studioRetrievals.receipt}->>'estimatedCny')::double precision), 0)`,
          unknown: sql<number>`(count(*) filter (where ${studioRetrievals.receipt}->>'estimatedCny' is null))::double precision`,
        })
        .from(studioRetrievals)
        .where(eq(studioRetrievals.lesson, lesson))
      return {
        sources: [
          ...sources.map(({ source }) => source),
          ...library.filter(({ id }) => !ids.has(id)),
        ].map(present),
        retrievals,
        totals,
      }
    },
    async act(
      action: KnowledgeAction,
      provider: KnowledgeProvider,
      signal: AbortSignal,
    ) {
      if (action.kind === 'source-search') {
        const { hits, misses, warnings } = await prepare(
          action.settings,
          provider,
          signal,
        )
        return { hits, misses, warnings }
      }
      if (action.kind === 'source-add') {
        const url = officialUrl(action.url)
        const reusable = await current(url, provider)
        if (reusable) return link(reusable.id)
        const [row] = await db
          .insert(studioSources)
          .values({
            url,
            provider: 'manual',
            fingerprint: fingerprint(''),
            title: new URL(url).hostname,
            excerpt: '',
          })
          .onConflictDoUpdate({
            target: [
              studioSources.url,
              studioSources.provider,
              studioSources.fingerprint,
            ],
            set: { url },
          })
          .returning({ id: studioSources.id })
        return link(row.id)
      }
      const source = await get(action.id)
      if (action.kind === 'source-refresh') {
        if (!(await linked()).some(({ source: { id } }) => id === source.id))
          throw new Error('请先将资料关联至当前课节。')
        return fetchSource(source.url, provider, signal, true)
      }
      if (action.kind === 'source-review') {
        if (!source.excerpt) throw new Error('请先抓取此资料的摘录。')
        return db
          .update(studioSources)
          .set({
            excerpt: action.excerpt ?? source.excerpt,
            reviewedAt: new Date(),
            reviewer: actor,
          })
          .where(
            and(
              eq(studioSources.id, source.id),
              sql`${studioSources.reviewedAt} is null`,
            ),
          )
      }
      await link(source.id, action.selected)
      await db
        .update(studioLessonSources)
        .set({ selected: Number(action.selected) })
        .where(
          and(
            eq(studioLessonSources.lesson, lesson),
            eq(studioLessonSources.sourceId, source.id),
          ),
        )
    },
  }
}
