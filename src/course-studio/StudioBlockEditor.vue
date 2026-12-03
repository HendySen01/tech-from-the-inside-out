<script setup lang="ts">
import type { Draft } from '../../server/course-generation/protocol'

type Block = Draft['lesson']['blocks'][number]
type Span = { kind: string; text: string }
type Field = {
  label: string
  path: (number | string)[]
  value: string
  multiline?: boolean
}

const props = defineProps<{ block: Block; readonly: boolean }>()
const value = defineModel<string>({ required: true })

function fields(): Field[] {
  const block = props.block
  const result: Field[] = []
  const text = (
    label: string,
    path: Field['path'],
    value?: string,
    multiline = false,
  ) => {
    if (value !== undefined) result.push({ label, path, value, multiline })
  }
  const rich = (label: string, path: Field['path'], spans: Span[]) => {
    spans.forEach((span, index) => {
      text(
        spans.length === 1
          ? label
          : `${label} · ${span.kind === 'code' ? '行内代码' : '片段'} ${index + 1}`,
        [...path, index, 'text'],
        span.text,
        span.kind === 'text',
      )
    })
  }
  if ('title' in block) text('标题', ['title'], block.title ?? '')
  if ('paragraphs' in block)
    block.paragraphs?.forEach((spans, index) =>
      rich('正文 ' + (index + 1), ['paragraphs', index], spans),
    )
  if (block.type === 'summary')
    block.points.forEach((spans, index) =>
      rich('要点 ' + (index + 1), ['points', index], spans),
    )
  if ('sample' in block && block.sample)
    text('代码', ['sample', 'source'], block.sample.source, true)
  if ('question' in block) {
    text('问题', ['question'], block.question)
    block.options.forEach(({ label }, index) =>
      text('选项 ' + (index + 1), ['options', index, 'label'], label),
    )
    text('答对反馈', ['correctFeedback'], block.correctFeedback)
    text('提示', ['hint'], block.hint)
  }
  if (block.type === 'practice') rich('实践要求', ['prompt'], block.prompt)
  if ('analysis' in block && block.analysis) {
    text('解析标题', ['analysis', 'label'], block.analysis.label)
    rich('解析', ['analysis', 'body'], block.analysis.body)
  }
  if (block.type === 'analysis') {
    text('解析标题', ['disclosure', 'label'], block.disclosure.label)
    rich('解析', ['disclosure', 'body'], block.disclosure.body)
  }
  return result
}

function item() {
  try {
    return JSON.parse(value.value).item
  } catch {
    return undefined
  }
}

function fieldValue(field: Field) {
  return (
    field.path.reduce((parent, key) => parent?.[key], item()?.block) ??
    field.value
  )
}

function update(path: Field['path'], next: string) {
  const draft = JSON.parse(value.value)
  const key = path.at(-1)
  if (key === undefined) return
  const parent = path
    .slice(0, -1)
    .reduce((parent, key) => parent?.[key], draft.item.block)
  if (!parent) return
  if (key === 'title' && !next.trim()) delete parent[key]
  else parent[key] = next
  value.value = JSON.stringify(draft, null, 2)
}

function setAnswer(next: string) {
  const draft = JSON.parse(value.value)
  draft.item.correctOption = next
  value.value = JSON.stringify(draft, null, 2)
}
</script>

<template>
  <div v-if="item()?.block" class="studio-fields">
    <label v-for="field in fields()" :key="field.path.join('.')">
      {{ field.label }}
      <textarea
        v-if="field.multiline"
        :class="{ 'studio-field-code': field.path[0] === 'sample' }"
        :value="fieldValue(field)"
        rows="3"
        :readonly="readonly"
        @change="
          update(field.path, ($event.target as HTMLTextAreaElement).value)
        "
      />
      <input
        v-else
        :value="fieldValue(field)"
        :readonly="readonly"
        @change="update(field.path, ($event.target as HTMLInputElement).value)"
      />
    </label>
    <label v-if="'options' in block && item().correctOption">
      正确选项
      <select
        :value="item().correctOption"
        :disabled="readonly"
        @change="setAnswer(($event.target as HTMLSelectElement).value)"
      >
        <option
          v-for="(option, index) in block.options"
          :key="option.id"
          :value="option.id"
        >
          选项 {{ index + 1 }}
        </option>
      </select>
    </label>
    <p v-if="!fields().length" class="studio-hint">
      此组件的专用字段可在高级 JSON 中编辑。
    </p>
  </div>
  <p v-else class="studio-hint">请在高级 JSON 中修正格式后返回表单。</p>
</template>
