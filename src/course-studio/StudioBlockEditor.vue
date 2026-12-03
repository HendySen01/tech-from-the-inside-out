<script setup lang="ts">
import type { Draft } from '../../server/course-generation/protocol'
import { teachingBlock, type InlineContent } from '../../shared/teaching/schema'
import StudioParagraph from './StudioParagraph.vue'

type Block = Draft['lesson']['blocks'][number]

type Field = {
  label: string
  path: (number | string)[]
  value: string | InlineContent[]
  code?: boolean
}

const props = defineProps<{ block: Block; readonly: boolean }>()
const value = defineModel<string>({ required: true })
const fieldShape = teachingBlock.safeParse(item()?.block).data ?? props.block

function fields(): Field[] {
  const block = fieldShape
  const result: Field[] = []
  const text = (
    label: string,
    path: Field['path'],
    value?: string,
    code = false,
  ) => {
    if (value !== undefined) result.push({ label, path, value, code })
  }
  const rich = (label: string, path: Field['path'], value: InlineContent[]) =>
    result.push({ label, path, value })
  const paragraphs = (
    label: string,
    path: Field['path'],
    content?: InlineContent[][],
  ) =>
    content?.forEach((parts, index) =>
      rich(label + (index + 1), [...path, index], parts),
    )
  const sample = (
    label: string,
    path: Field['path'],
    source?: { source: string },
  ) => text(label, [...path, 'source'], source?.source, true)
  if ('title' in block) text('标题', ['title'], block.title ?? '')
  if ('paragraphs' in block)
    paragraphs('正文 ', ['paragraphs'], block.paragraphs)
  if (block.type === 'concept') paragraphs('步骤 ', ['steps'], block.steps)
  if (block.type === 'summary') paragraphs('要点 ', ['points'], block.points)
  if (block.type === 'comparison')
    block.cases.forEach((entry, index) =>
      rich(
        '对照 ' + (index + 1),
        ['cases', index, 'description'],
        entry.description,
      ),
    )
  if (block.type === 'comparison-table')
    block.rows.forEach((row, index) =>
      paragraphs('第 ' + (index + 1) + ' 行 · 列 ', ['rows', index], row),
    )
  if ('sample' in block) sample('代码', ['sample'], block.sample)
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
    sample('解析代码', ['analysis', 'sample'], block.analysis.sample)
  }
  if (block.type === 'analysis') {
    text('解析标题', ['disclosure', 'label'], block.disclosure.label)
    rich('解析', ['disclosure', 'body'], block.disclosure.body)
    sample('解析代码', ['disclosure', 'sample'], block.disclosure.sample)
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

function update(path: Field['path'], next: string | InlineContent[]) {
  const draft = JSON.parse(value.value)
  const key = path.at(-1)
  if (key === undefined) return
  const parent = path
    .slice(0, -1)
    .reduce((parent, key) => parent?.[key], draft.item.block)
  if (!parent) return
  if (key === 'title' && typeof next === 'string' && !next.trim())
    delete parent[key]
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
    <p
      v-if="fields().some(({ value }) => Array.isArray(value))"
      class="studio-hint"
    >
      用反引号标记行内代码，例如 <code>&#96;typeof x&#96;</code>。
    </p>
    <template v-for="field in fields()" :key="field.path.join('.')">
      <StudioParagraph
        v-if="Array.isArray(field.value)"
        :label="field.label"
        :parts="fieldValue(field)"
        :readonly="readonly"
        @change="update(field.path, $event)"
      />
      <div v-else-if="field.code">
        <label>
          {{ field.label }}
          <textarea
            class="studio-field-code"
            :value="fieldValue(field)"
            rows="5"
            spellcheck="false"
            :readonly="readonly"
            @input="
              update(field.path, ($event.target as HTMLTextAreaElement).value)
            "
          />
        </label>
        <pre
          class="studio-inline-preview"
          :aria-label="field.label + '预览'"
        ><code>{{ fieldValue(field) }}</code></pre>
      </div>
      <label v-else>
        {{ field.label }}
        <input
          :value="fieldValue(field)"
          :readonly="readonly"
          @input="update(field.path, ($event.target as HTMLInputElement).value)"
        />
      </label>
    </template>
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
