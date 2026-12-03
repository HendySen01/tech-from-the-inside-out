import type { InlineContent } from '../../shared/teaching/schema'

const special = /[\\`[\]]/g
const escaped = /\\([\\`[\]])/g
const escapeText = (text: string) => text.replace(special, '\\$&')
const unescapeText = (text: string) => text.replace(escaped, '$1')

export function formatParagraph(parts: InlineContent[]): string {
  return parts
    .map((part) => {
      const text = escapeText(part.text)
      if (part.kind === 'code') return '`' + text + '`'
      if (part.kind === 'lesson-link')
        return `[${text}](lesson:${part.lessonId})`
      return text
    })
    .join('')
}

export function parseParagraph(
  text: string,
  original: InlineContent[] = [],
): InlineContent[] {
  if (text === formatParagraph(original)) return original
  const parts: InlineContent[] = []
  const tokens =
    /\\[\\`[\]]|`((?:\\[\s\S]|[^\\`])+?)`|\[((?:\\[\s\S]|[^\\\]])+?)\]\(lesson:([a-z0-9]+(?:-[a-z0-9]+)*)\)/g
  let start = 0
  for (const token of text.matchAll(tokens)) {
    const [source, code, label, lessonId] = token
    if (code === undefined && label === undefined) continue
    if (token.index > start)
      parts.push({
        kind: 'text',
        text: unescapeText(text.slice(start, token.index)),
      })
    parts.push(
      code !== undefined
        ? { kind: 'code', text: unescapeText(code) }
        : { kind: 'lesson-link', text: unescapeText(label), lessonId },
    )
    start = token.index + source.length
  }
  if (start < text.length)
    parts.push({ kind: 'text', text: unescapeText(text.slice(start)) })
  return parts
}
