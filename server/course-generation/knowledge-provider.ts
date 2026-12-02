import { createHash } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { BlockList } from 'node:net'
import { z } from 'zod'
import { readDeepSeekConfig } from './provider.ts'

const official = new Map([
  ['tc39.es', ['/ecma262/']],
  [
    'developer.mozilla.org',
    ['/en-US/docs/Web/JavaScript/', '/zh-CN/docs/Web/JavaScript/'],
  ],
  ['www.typescriptlang.org', ['/docs/']],
  ['docs.python.org', ['/3/']],
  ['vuejs.org', ['/guide/', '/api/']],
  ['html.spec.whatwg.org', ['/multipage/']],
  ['dom.spec.whatwg.org', ['/']],
  ['fetch.spec.whatwg.org', ['/']],
  ['docs.npmjs.com', ['/cli/']],
  ['vite.dev', ['/guide/']],
  ['modelcontextprotocol.io', ['/specification/', '/docs/']],
  ['developers.openai.com', ['/api/docs/']],
  [
    'api-docs.deepseek.com',
    ['/zh-cn/guides/', '/zh-cn/api/', '/guides/', '/api/'],
  ],
])

const restricted = new BlockList()
for (const [network, size] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const)
  restricted.addSubnet(network, size, 'ipv4')
restricted.addSubnet('2001:db8::', 32, 'ipv6')
restricted.addSubnet('2002::', 16, 'ipv6')
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')

async function resolveDocumentationHost(hostname: string) {
  const addresses = await lookup(hostname, { all: true })
  return (
    addresses.length > 0 &&
    addresses.every(({ address, family }) =>
      family === 4
        ? !restricted.check(address, 'ipv4')
        : globalV6.check(address, 'ipv6') && !restricted.check(address, 'ipv6'),
    )
  )
}

export function officialUrl(input: string) {
  if (input.length > 2048) throw new Error('资料链接过长。')
  const url = URL.parse(input)
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    !official
      .get(url.hostname)
      ?.some((prefix) => url.pathname.startsWith(prefix)) ||
    /%(?:2f|5c|25|00|0d|0a)/i.test(url.pathname)
  )
    throw new Error('请选择受支持的 HTTPS 官方技术文档链接。')
  url.hash = ''
  return url.href
}

const searchEnvelope = z.object({
  results: z
    .array(
      z.object({
        url: z.string(),
        title: z.string(),
        rerank_score: z.number().min(0).max(3),
        authority: z.number().int().min(-1).max(4),
      }),
    )
    .max(50),
})
const pageEnvelope = z.object({ title: z.string(), content: z.string().min(1) })
export type SearchHit = z.infer<typeof searchEnvelope>['results'][number]
export type ToolReceipt = {
  tool: 'search' | 'fetch'
  status: 'succeeded' | 'empty' | 'failed'
  elapsedMs: number
  estimatedCny: number | null
  requestId?: string
  error?: string
  dispatched?: false
}
type RecordTool = (receipt: ToolReceipt) => Promise<void>
export type KnowledgeProvider = {
  source: 'mock' | 'deepseek'
  search(
    query: string,
    signal: AbortSignal,
    record: RecordTool,
  ): Promise<SearchHit[]>
  page(
    url: string,
    signal: AbortSignal,
    record: RecordTool,
  ): Promise<z.infer<typeof pageEnvelope>>
}

async function readLimitedJson(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('missing-body')
  const decoder = new TextDecoder()
  let length = 0
  let body = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(body + decoder.decode()) as unknown
      length += value.byteLength
      if (length > 512_000) throw new Error('response-too-large')
      body += decoder.decode(value, { stream: true })
    }
  } finally {
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

export function deepSeekKnowledge(
  env: NodeJS.ProcessEnv,
  request = fetch,
  resolveHost = resolveDocumentationHost,
): KnowledgeProvider {
  const { DEEPSEEK_API_KEY: key } = readDeepSeekConfig(env)
  async function call<T>(
    tool: ToolReceipt['tool'],
    body: object,
    signal: AbortSignal,
    record: RecordTool,
    schema: z.ZodType<T>,
    nonempty: (result: T) => boolean,
  ) {
    const started = performance.now()
    const receipt: ToolReceipt = {
      tool,
      status: 'failed',
      elapsedMs: 0,
      estimatedCny: null,
    }
    try {
      const response = await request(
        'https://api.deepseek.com/v1/tools/' + tool,
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
          headers: {
            Authorization: 'Bearer ' + key,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      )
      receipt.requestId = (
        response.headers.get('x-request-id') ??
        response.headers.get('x-ds-trace-id')
      )?.replaceAll(key, '[redacted]')
      if (!response.ok) {
        receipt.estimatedCny = 0
        receipt.error = 'HTTP ' + response.status
        void response.body?.cancel().catch(() => undefined)
        throw new Error('tool-http-error')
      }
      const data = schema.parse(await readLimitedJson(response))
      receipt.status = nonempty(data) ? 'succeeded' : 'empty'
      receipt.estimatedCny = receipt.status === 'succeeded' ? 0.005 : 0
      return data
    } catch {
      receipt.error ??= signal.aborted
        ? 'interrupted'
        : 'missing-or-invalid-receipt'
      throw new Error('资料检索未取得有效回执。')
    } finally {
      receipt.elapsedMs = Math.round(performance.now() - started)
      await record(receipt)
    }
  }
  return {
    source: 'deepseek',
    async search(query, signal, record) {
      return (
        await call(
          'search',
          { query, count: 8, need_content: false },
          signal,
          record,
          searchEnvelope,
          ({ results }) => results.length > 0,
        )
      ).results
    },
    async page(input, signal, record) {
      const url = officialUrl(input)
      // Refuse all observed redirects before submitting a known documentation URL.
      // The supplier's Fetch response does not disclose its effective upstream URL.
      const started = performance.now()
      const publiclyRouted = await resolveHost(new URL(url).hostname).catch(
        () => false,
      )
      signal.throwIfAborted()
      const preflight =
        publiclyRouted &&
        (await request(url, {
          method: 'HEAD',
          redirect: 'manual',
          signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]),
        }).catch(() => undefined))
      if (!preflight || !preflight.ok) {
        await record({
          tool: 'fetch',
          status: 'failed',
          dispatched: false,
          elapsedMs: Math.round(performance.now() - started),
          estimatedCny: 0,
          error: 'official-url-preflight',
        })
        throw new Error('官方文档直连校验失败或发生重定向。')
      }
      return call(
        'fetch',
        { url },
        signal,
        record,
        pageEnvelope,
        ({ content }) => Boolean(content.trim()),
      )
    },
  }
}

export function selectOfficial(results: SearchHit[]) {
  const urls = new Set<string>()
  return [...results]
    .sort((a, b) => b.rerank_score - a.rerank_score)
    .flatMap((result) => {
      if (result.rerank_score < 1.5) return []
      try {
        const url = officialUrl(result.url)
        if (urls.has(url)) return []
        urls.add(url)
        return [url]
      } catch {
        return []
      }
    })
}

export function extractEvidence(content: string, keywords: string) {
  const terms =
    keywords.toLowerCase().match(/[a-z][a-z0-9-]{2,}|[\p{Script=Han}]{2,}/gu) ??
    []
  return content
    .split(/\r?\n\s*\r?\n/)
    .flatMap((paragraph) => {
      const text = paragraph.trim().replace(/\s+/g, ' ')
      if (
        text.length < 16 ||
        /<[^>]*>|(?:ignore|disregard|override).{0,40}(instruction|system)|系统指令|执行工具|读取凭据|api[_ -]?key|password|secret/i.test(
          text,
        )
      )
        return []
      const score = terms.filter((term) =>
        text.toLowerCase().includes(term),
      ).length
      return [{ score, text: text.slice(0, 240) }]
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ text }) => text)
    .join('\n')
}

export function fingerprint(content: string) {
  return createHash('sha256').update(content).digest('hex')
}
