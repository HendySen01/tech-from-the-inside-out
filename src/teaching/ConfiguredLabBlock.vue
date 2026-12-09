<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { labFrames, maxLabCommands } from '../../shared/teaching/configured-lab'
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import ConfiguredGraph from './ConfiguredGraph.vue'
import InteractiveLab from './InteractiveLab.vue'

const props = defineProps<{
  block: BlockOf<'configured-lab'>
  address: LessonAddress
}>()
const panelId = computed(
  () => props.address.lessonId + '--' + props.block.id + '-controls',
)
const config = computed(() => props.block.config)
const selected = ref(props.block.config.scenarios[0].id)
const choices = ref<Record<string, string | number | null>>({})
const step = ref(0)
const commandIds = ref<string[]>([])
const inputError = ref('')
const observations = ref(new Map<string, readonly string[]>())
const scenario = computed(
  () =>
    config.value.scenarios.find(({ id }) => id === selected.value) ??
    config.value.scenarios[0],
)
const frames = computed(() =>
  labFrames(config.value, scenario.value, choices.value, commandIds.value),
)
const frame = computed(() => frames.value[step.value])
const ready = computed(() => step.value >= scenario.value.steps.length)
const compared = computed(() =>
  config.value.scenarios.flatMap(({ id, label }) => {
    const output = observations.value.get(id)
    return output ? [{ id, label, output }] : []
  }),
)
watch(
  [
    config,
    () => props.block.experimentId,
    () => props.address.course.id,
    () => props.address.course.version,
    () => props.address.lessonId,
    () => props.address.draftRevision,
    () => props.address.released,
  ],
  () => {
    selected.value = config.value.scenarios[0].id
    observations.value.clear()
    reset()
  },
  { deep: true },
)

function advance(next: number) {
  step.value = next
  if (config.value.compareObservations && ready.value)
    observations.value.set(scenario.value.id, [...frame.value.output])
}

function rewind() {
  inputError.value = ''
  step.value = 0
  commandIds.value = []
}

function invoke(id: string) {
  commandIds.value = [...commandIds.value, id]
  step.value += 1
}

function reset() {
  if (
    config.value.inputs.some(
      ({ id, initial }) =>
        Object.hasOwn(choices.value, id) && choices.value[id] !== initial,
    )
  )
    observations.value.clear()
  choices.value = {}
  rewind()
}

function changeInput(id: string, value: string | number | null) {
  const current = Object.hasOwn(choices.value, id)
    ? choices.value[id]
    : config.value.inputs.find((entry) => entry.id === id)?.initial
  if (value !== current) observations.value.clear()
  choices.value = { ...choices.value, [id]: value }
  rewind()
}

function changeInteger(
  entry: Extract<(typeof config.value.inputs)[number], { type: 'integer' }>,
  event: Event,
) {
  const element = event.target as HTMLInputElement
  const value = element.valueAsNumber
  if (!Number.isInteger(value) || value < entry.min || value > entry.max) {
    element.value = String(choices.value[entry.id] ?? entry.initial)
    inputError.value = `${entry.label}请输入 ${entry.min} 到 ${entry.max} 的整数。`
    return
  }
  changeInput(entry.id, value)
}
</script>

<template>
  <InteractiveLab
    v-if="config.scenarios[0].scene"
    :block="block"
    :address="address"
  />
  <section v-else class="configured-lab" :aria-labelledby="panelId + '-title'">
    <h2 :id="panelId + '-title'">{{ block.title }}</h2>
    <p>{{ block.prompt }}</p>
    <p class="lab-note">受控模拟。代码用于对照步骤。</p>
    <div class="lab-controls">
      <label v-if="config.scenarios.length > 1">
        实验方案
        <select v-model="selected" @change="rewind">
          <option
            v-for="item in config.scenarios"
            :key="item.id"
            :value="item.id"
          >
            {{ item.label }}
          </option>
        </select>
      </label>
      <div v-for="entry in config.inputs" :key="entry.id" class="lab-input">
        <label :for="panelId + '-' + entry.id">{{ entry.label }}</label>
        <select
          v-if="entry.type === 'select'"
          :id="panelId + '-' + entry.id"
          :value="choices[entry.id] ?? entry.initial"
          @change="
            changeInput(entry.id, ($event.target as HTMLSelectElement).value)
          "
        >
          <option
            v-for="option in entry.options"
            :key="option.id"
            :value="option.id"
          >
            {{ option.label }}
          </option>
        </select>
        <template v-else>
          <input
            :id="panelId + '-' + entry.id"
            type="number"
            :min="entry.min"
            :max="entry.max"
            :step="1"
            :disabled="choices[entry.id] === null"
            :value="
              choices[entry.id] === null
                ? ''
                : (choices[entry.id] ?? entry.initial)
            "
            @change="changeInteger(entry, $event)"
          />
          <label v-if="entry.allowMissing" class="omission"
            ><input
              type="checkbox"
              :checked="choices[entry.id] === null"
              @change="
                changeInput(
                  entry.id,
                  ($event.target as HTMLInputElement).checked
                    ? null
                    : entry.initial,
                )
              "
            />省略{{ entry.label }}</label
          >
        </template>
      </div>
    </div>
    <p v-if="inputError" role="alert">{{ inputError }}</p>
    <div class="lab-actions">
      <button
        class="button secondary"
        type="button"
        :disabled="ready"
        @click="advance(step + 1)"
      >
        执行下一步
      </button>
      <button
        class="button secondary"
        type="button"
        @click="ready ? rewind() : advance(scenario.steps.length)"
      >
        {{ ready ? '回到起点' : scenario.commands ? '完成准备' : '运行至结束' }}
      </button>
      <button class="button secondary" type="button" @click="reset">
        {{ config.compareObservations ? '重置当前实验' : '重置实验' }}
      </button>
      <button
        v-if="config.compareObservations && compared.length"
        class="button secondary"
        type="button"
        @click="observations.clear()"
      >
        清除观察记录
      </button>
    </div>
    <div
      v-if="scenario.commands"
      class="lab-actions"
      role="group"
      aria-label="准备完成后可调用"
    >
      <button
        v-for="command in scenario.commands"
        :key="command.id"
        class="button secondary"
        type="button"
        :disabled="!ready || commandIds.length === maxLabCommands"
        @click="invoke(command.id)"
      >
        {{ command.button }}
      </button>
    </div>
    <p role="status" class="lab-status">
      <template v-if="commandIds.length"
        >已调用 {{ commandIds.length }} 次<span
          v-if="commandIds.length === maxLabCommands"
          >，可重置后继续</span
        ></template
      >
      <template v-else>{{ step }} / {{ scenario.steps.length }} 步</template
      ><span v-if="frame.line"> · 第 {{ frame.line }} 行</span> ·
      {{ frame.label }}
      <span v-if="frame.exception" class="lab-exception">
        抛出 <code>{{ frame.exception.name }}</code> ·
        {{ frame.exception.caught ? '由示例捕获' : '未捕获，执行中断' }}
      </span>
    </p>
    <div class="lab-workspace">
      <div class="lab-code" tabindex="0" aria-label="源码与当前行">
        <div
          v-for="(line, index) in scenario.code"
          :key="index"
          class="lab-code-line"
          :class="{ 'lab-code-active': frame.line === index + 1 }"
          :aria-current="frame.line === index + 1 ? 'step' : undefined"
        >
          <span aria-hidden="true">{{ index + 1 }}</span><code>{{ line }}</code>
        </div>
      </div>
      <ConfiguredGraph :graph="scenario.graph ?? config.graph" :frame="frame" />
    </div>
    <div class="lab-output" aria-label="控制台输出">
      <h3>控制台输出</h3>
      <ol v-if="frame.output.length">
        <li v-for="(value, index) in frame.output" :key="index">
          <code>{{ value }}</code>
        </li>
      </ol>
      <p v-else class="lab-note">暂无输出</p>
    </div>
    <p v-if="config.compareObservations" class="lab-note" role="status">
      已完成 {{ compared.length }} /
      {{ config.scenarios.length }} 个方案的观察。
      <span v-if="config.inputs.length">更改输入会清除观察记录。</span>
    </p>
    <details v-if="compared.length >= 2" class="explanation lab-comparison">
      <summary>对照已观察结果</summary>
      <div class="lab-observations">
        <div v-for="item in compared" :key="item.id" class="lab-output">
          <h3>{{ item.label }}</h3>
          <ol v-if="item.output.length">
            <li v-for="(value, index) in item.output" :key="index">
              <code>{{ value }}</code>
            </li>
          </ol>
          <p v-else class="lab-note">无输出</p>
        </div>
      </div>
    </details>
  </section>
</template>

<style scoped>
.configured-lab {
  min-width: 0;
}
.lab-note {
  color: var(--color-text-muted);
}
.lab-controls,
.lab-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem 1rem;
  align-items: start;
  margin-block: 0.8rem;
}
.lab-controls label,
.lab-input {
  display: grid;
  gap: 0.25rem;
  max-width: 100%;
}
.lab-controls .omission {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.lab-controls :is(select, input[type='number']) {
  max-width: 100%;
  padding: 0.35rem 0.5rem;
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 0.35rem;
  font: inherit;
}
.lab-controls input[type='number'] {
  width: 12rem;
}
.lab-controls select {
  min-width: min(12rem, 100%);
}
.lab-status {
  border-inline-start: 2px solid var(--color-accent);
  padding-inline-start: 0.7rem;
}
.lab-exception {
  display: block;
  margin-block-start: 0.3rem;
  font-weight: 600;
}
.lab-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.8rem;
}
.lab-code,
.lab-output {
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: 0.45rem;
  background: var(--color-surface);
  padding: 0.65rem;
}
.lab-code {
  overflow: auto;
  align-self: start;
}
.lab-code-line {
  display: grid;
  grid-template-columns: 2rem max-content;
  min-width: max-content;
  padding-block: 0.15rem;
  border-inline-start: 2px solid transparent;
}
.lab-code-line > span {
  color: var(--color-text-muted);
  text-align: center;
}
.lab-code-line code {
  white-space: pre;
}
.lab-code-active {
  border-inline-start-color: var(--color-accent);
  background: color-mix(in srgb, var(--color-accent) 16%, transparent);
}
.lab-output {
  margin-block-start: 0.8rem;
}
.lab-output h3,
.lab-output p {
  margin-block: 0;
}
.lab-output ol {
  margin-block-end: 0;
  overflow-wrap: anywhere;
}
.lab-observations {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(7rem, 100%), 1fr));
  gap: 0.5rem;
  overflow-wrap: anywhere;
}
.lab-observations ol {
  padding-inline-start: 1.35rem;
}
@media (max-width: 700px) {
  .lab-workspace {
    grid-template-columns: minmax(0, 1fr);
  }
  .lab-observations h3 {
    min-block-size: 2.5em;
  }
}
</style>
