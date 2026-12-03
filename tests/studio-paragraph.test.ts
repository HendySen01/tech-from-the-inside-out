import { expect, test } from 'vitest'
import type { InlineContent } from '../shared/teaching/schema.ts'
import {
  formatParagraph,
  parseParagraph,
} from '../src/course-studio/paragraph-text.ts'

test('round trips punctuation, literal delimiters, exact code whitespace and lesson links', () => {
  const parts: InlineContent[] = [
    { kind: 'text', text: '  中文，保留 [说明] 和 ` 符号。\t' },
    { kind: 'code', text: ' `你好 ${name}` ' },
    { kind: 'code', text: 'C:\\dev\\' },
    { kind: 'text', text: '  接着看 ' },
    { kind: 'lesson-link', lessonId: 'scope', text: '作用域 [复习] `标签' },
    { kind: 'text', text: '。\n下一行  ' },
  ]
  const source = formatParagraph(parts)
  expect(parseParagraph(source)).toEqual(parts)
  expect(parseParagraph(source + '！', parts)).toEqual([
    ...parts.slice(0, -1),
    { kind: 'text', text: '。\n下一行  ！' },
  ])
})

test('keeps unedited span boundaries and treats incomplete syntax as text', () => {
  const original: InlineContent[] = [
    { kind: 'text', text: '原文' },
    { kind: 'text', text: '，包含分开的片段。' },
  ]
  expect(parseParagraph(formatParagraph(original), original)).toBe(original)
  expect(parseParagraph('先输入 `typeof')).toEqual([
    { kind: 'text', text: '先输入 `typeof' },
  ])
  expect(parseParagraph('[外部链接](https://example.com)')).toEqual([
    { kind: 'text', text: '[外部链接](https://example.com)' },
  ])
})
