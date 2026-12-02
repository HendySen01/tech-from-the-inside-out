export const bodyMarkdownInstructions = [
  '返回受限 Markdown。依次使用且仅使用 # Understand、# Explain、# Review 三个独立行作为环节标记。',
  '每个环节必须有 ## 中文标题。标题只写普通文字。用空行分隔中文段落。开场给出待观察的代码，标题与段落保留悬念。',
  'Understand 与 Explain 最多各有一个 JavaScript 围栏（```javascript 开始、``` 结束）。代码只供阅读。若围栏前后都有段落，用空行分隔。',
  'Review 只写以「- 」起始的单行总结要点。行内允许单对反引号标记代码。其余内容使用普通文本。',
  '不要输出额外标题、链接、列表、HTML、整篇围栏或格式说明。',
  '逐项核对每个算式、控制台输出和调用表达式的值。把可以直接读出的结论留到 Explain 和 Review。',
  '输出骨架如下。保留三个英文标记，其余替换为真实课文。',
  '# Understand\n## 观察标题\n\n引出一个待验证的问题。',
  '# Explain\n## 解释标题\n\n写出调用的解释和各个可核对的结果。',
  '# Review\n## 回顾标题\n- 写出一个总结要点。',
].join('\n')

const sections = ['Understand', 'Explain', 'Review'] as const
const fence = '```'

function invalid(line: number): never {
  throw new Error(`正文 Markdown 第 ${line} 行不符合环节、段落或代码围栏格式。`)
}

function rich(text: string, line: number) {
  if (/!?\[[^\]]*\]\s*[([]/.test(text)) invalid(line)
  const spans = text.split('`')
  if (spans.length % 2 === 0 || spans.some((span, i) => i % 2 && !span.trim()))
    invalid(line)
  return spans.flatMap((span, i) =>
    span ? [{ kind: i % 2 ? 'code' : 'text', text: span }] : [],
  )
}

export function parseBodyMarkdown(raw: string) {
  const rows = raw.replaceAll('\r\n', '\n').split('\n')
  let index = 0
  const blanks = () => {
    while (index < rows.length && !rows[index].trim()) index++
  }
  const parsed = sections.map((section) => {
    blanks()
    if (rows[index++] !== '# ' + section) invalid(index)
    blanks()
    const title = rows[index++]?.match(/^## ([^#].*)$/)?.[1].trim()
    if (!title || /[`[\]]/.test(title)) invalid(index)
    const paragraphs: ReturnType<typeof rich>[] = []
    const points: ReturnType<typeof rich>[] = []
    let source: string | undefined
    let codeAfter = 0
    for (
      blanks();
      index < rows.length && !rows[index].startsWith('# ');
      blanks()
    ) {
      if (section === 'Review') {
        const point = rows[index++]?.match(/^- (\S.*)$/)?.[1]
        if (!point) invalid(index)
        points.push(rich(point, index))
        continue
      }
      if (rows[index] === fence + 'javascript') {
        if (source !== undefined || !paragraphs.length) invalid(index + 1)
        codeAfter = paragraphs.length
        const start = ++index
        while (index < rows.length && rows[index] !== fence) index++
        source = rows.slice(start, index).join('\n')
        if (index === rows.length || !source.trim()) invalid(start)
        index++
        continue
      }
      const start = index
      const paragraph: string[] = []
      while (index < rows.length && rows[index].trim()) {
        const row = rows[index]
        if (/^(?:\s{0,3}(?:#|[-*+] |\d+\. |>|~~~|```))/.test(row)) break
        paragraph.push(row.trim())
        index++
      }
      if (!paragraph.length) invalid(index + 1)
      paragraphs.push(rich(paragraph.join(' '), start + 1))
    }
    if (!(section === 'Review' ? points.length : paragraphs.length))
      invalid(index + 1)
    return { title, paragraphs, points, source, codeAfter }
  })
  if (index < rows.length) invalid(index + 1)
  const [opening, explanation, summary] = parsed
  const prose = (
    stage: 'understand' | 'explain',
    { title, paragraphs, source, codeAfter }: (typeof parsed)[number],
  ) => [
    {
      stage,
      block: {
        type: 'explanation',
        title,
        paragraphs: source ? paragraphs.slice(0, codeAfter) : paragraphs,
      },
    },
    ...(source
      ? [
          {
            stage,
            block: { type: 'code', sample: { language: 'javascript', source } },
          },
          ...(codeAfter < paragraphs.length
            ? [
                {
                  stage,
                  block: {
                    type: 'explanation',
                    paragraphs: paragraphs.slice(codeAfter),
                  },
                },
              ]
            : []),
        ]
      : []),
  ]
  return {
    opening: prose('understand', opening),
    explanation: prose('explain', explanation),
    summary: [
      {
        stage: 'review',
        block: {
          type: 'summary',
          title: summary.title,
          points: summary.points,
        },
      },
    ],
  }
}
