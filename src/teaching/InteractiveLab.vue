<script setup lang="ts">
import { computed, onMounted, shallowRef, useId, watch } from 'vue'
import {
  labCode,
  labFrames,
  maxInteractiveCommands,
} from '../../shared/teaching/configured-lab'
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import { useLearningScope } from '../preview/learning-scope'
import {
  restoreExploration,
  startExploration,
  type Exploration,
} from './lab-exploration'
import RelationshipCanvas from './RelationshipCanvas.vue'

const props = defineProps<{
  block: BlockOf<'configured-lab'>
  address: LessonAddress
}>()
const { storageKey, transient } = useLearningScope()
const id = useId()
const state = shallowRef(startExploration(props.block.config))
const inputError = shallowRef('')
const storageError = shallowRef(false)
const sourcePanel = shallowRef<HTMLOListElement>()
const config = computed(() => props.block.config)
const key = computed(() =>
  storageKey(
    `exploration.v1.${props.address.course.id}.${props.address.course.version}.${props.address.lessonId}.${props.block.experimentId}`,
  ),
)
const scenario = computed(
  () =>
    config.value.scenarios.find((row) => row.id === state.value.scenario) ??
    config.value.scenarios[0],
)
const graph = computed(() => scenario.value.graph ?? config.value.graph)
const inputs = computed(() =>
  config.value.inputs.filter(
    (input) =>
      input.type === 'integer' &&
      scenario.value.scene?.visibleInputs.includes(input.id),
  ),
)
const frames = computed(() =>
  labFrames(
    config.value,
    scenario.value,
    state.value.choices,
    state.value.commands,
  ),
)
const frame = computed(() => frames.value[state.value.cursor])
const code = computed(() =>
  labCode(config.value, scenario.value, state.value.choices),
)
const history = computed(() =>
  frames.value
    .slice(0, state.value.cursor + 1)
    .flatMap((frame) => (frame.command ? [frame.command] : [])),
)
const latest = computed(() => history.value.at(-1))
const preparing = computed(
  () => state.value.cursor < scenario.value.steps.length,
)
const pending = computed(() => state.value.cursor < frames.value.length - 1)

function restore() {
  state.value = startExploration(config.value)
  inputError.value = ''
  storageError.value = false
  if (transient) return
  try {
    state.value =
      restoreExploration(config.value, localStorage.getItem(key.value)) ??
      state.value
  } catch {
    storageError.value = true
  }
}
onMounted(restore)
watch([key, config], restore)
watch(
  () => frame.value.line,
  () => {
    const panel = sourcePanel.value
    const line = panel?.querySelector<HTMLElement>('[data-active="true"]')
    if (!panel || !line) return
    const box = line.getBoundingClientRect()
    const viewport = panel.getBoundingClientRect()
    if (box.bottom > viewport.bottom)
      panel.scrollTop += box.bottom - viewport.bottom + 4
    else if (box.top < viewport.top)
      panel.scrollTop -= viewport.top - box.top + 4
  },
  { flush: 'post' },
)

function commit(next: Exploration) {
  state.value = next
  if (transient) return
  try {
    localStorage.setItem(key.value, JSON.stringify(next))
  } catch {
    storageError.value = true
  }
}

function restart(
  scenarioId = scenario.value.id,
  choices = state.value.choices,
  inspect = false,
) {
  const target = config.value.scenarios.find((item) => item.id === scenarioId)
  if (!target) return
  inputError.value = ''
  commit({
    ...state.value,
    scenario: target.id,
    choices,
    commands: [],
    cursor: inspect ? 0 : target.steps.length,
  })
}

function inputValue(input: (typeof inputs.value)[number]) {
  return Object.hasOwn(state.value.choices, input.id)
    ? state.value.choices[input.id]
    : input.initial
}

function updateInput(input: (typeof inputs.value)[number], event: Event) {
  if (input.type !== 'integer') return
  const element = event.target as HTMLInputElement
  const value = element.valueAsNumber
  if (!Number.isInteger(value) || value < input.min || value > input.max) {
    element.value = String(inputValue(input))
    inputError.value = `${input.label}请输入 ${input.min} 到 ${input.max} 的整数。`
    return
  }
  restart(scenario.value.id, { ...state.value.choices, [input.id]: value })
}

function invoke(command: NonNullable<typeof scenario.value.commands>[number]) {
  if (pending.value || state.value.commands.length >= maxInteractiveCommands)
    return
  const phases = (command.before?.length ?? 0) + 1
  commit({
    ...state.value,
    commands: [...state.value.commands, command.id],
    cursor: state.value.cursor + (state.value.stepping ? 1 : phases),
  })
}
</script>

<template>
  <section
    v-if="scenario.scene"
    class="interactive-lab"
    :aria-labelledby="id + '-title'"
  >
    <h2 :id="id + '-title'">{{ block.title }}</h2>
    <p>{{ block.prompt }}</p>
    <div class="exploration">
      <div class="explore-settings">
        <label v-if="config.scenarios.length > 1">
          实验方案
          <select
            :value="scenario.id"
            @change="restart(($event.target as HTMLSelectElement).value)"
          >
            <option
              v-for="variant in config.scenarios"
              :key="variant.id"
              :value="variant.id"
            >
              {{ variant.label }}
            </option>
          </select>
        </label>
        <label v-for="input in inputs" :key="input.id">
          {{ input.label }}
          <input
            v-if="input.type === 'integer'"
            type="number"
            step="1"
            :min="input.min"
            :max="input.max"
            :value="inputValue(input)"
            @change="updateInput(input, $event)"
          />
        </label>
      </div>
      <p v-if="inputError" role="alert">{{ inputError }}</p>
      <div class="explore-actions" role="group" aria-label="实验操作">
        <button
          v-for="command in scenario.commands"
          :key="command.id"
          class="button secondary invoke"
          type="button"
          :disabled="
            pending || state.commands.length === maxInteractiveCommands
          "
          @click="invoke(command)"
        >
          {{ command.button }}
        </button>
      </div>
      <div class="explore-actions utility">
        <label
          ><input
            type="checkbox"
            :checked="state.stepping"
            @change="
              commit({
                ...state,
                stepping: ($event.target as HTMLInputElement).checked,
              })
            "
          />逐步调用</label
        >
        <button
          v-if="pending"
          class="button secondary"
          type="button"
          @click="commit({ ...state, cursor: state.cursor + 1 })"
        >
          下一步
        </button>
        <button
          v-if="preparing"
          class="button secondary"
          type="button"
          @click="commit({ ...state, cursor: scenario.steps.length })"
        >
          完成准备
        </button>
        <button
          v-else
          class="button secondary"
          type="button"
          @click="restart(scenario.id, state.choices, true)"
        >
          逐步创建
        </button>
        <button
          class="button secondary"
          type="button"
          @click="restart(scenario.id, {})"
        >
          重置实验
        </button>
      </div>
      <p class="explore-status" role="status">
        <span v-if="frame.line">第 {{ frame.line }} 行 · </span
        >{{ frame.label }}
        <span
          v-if="state.commands.length === maxInteractiveCommands && !pending"
        >
          可重置后继续探索。</span
        >
      </p>
      <div class="explore-views">
        <RelationshipCanvas
          :graph="graph"
          :scene="scenario.scene"
          :frame="frame"
        />
        <ol
          ref="sourcePanel"
          class="explore-source"
          aria-label="示例代码与当前行"
          tabindex="0"
        >
          <li
            v-for="(line, index) in code"
            :key="index"
            :data-active="frame.line === index + 1"
            :aria-current="frame.line === index + 1 ? 'step' : undefined"
          >
            <span aria-hidden="true">{{ index + 1 }}</span><code>{{
              line
            }}</code>
          </li>
        </ol>
      </div>
      <div class="explore-results">
        <section aria-label="控制台输出">
          <h3>控制台输出</h3>
          <p v-if="!latest" class="muted">调用后显示结果</p>
          <p v-else class="latest-return">
            <span>{{ latest.button }} →</span>
            <code>{{ latest.result.join('，') || '未打印' }}</code>
          </p>
          <output class="console-output" aria-label="最近输出">{{
            frame.output.slice(-12).join(' · ')
          }}</output>
        </section>
        <section aria-label="操作历史">
          <h3>操作历史 <small v-if="history.length > 12">最近 12 次</small></h3>
          <p v-if="!history.length" class="muted">尚未调用</p>
          <ol
            v-else
            class="explore-history"
            :start="history.slice(-12)[0].number"
            tabindex="0"
          >
            <li v-for="entry in history.slice(-12)" :key="entry.number">
              <span>{{ entry.button }}</span><code>{{
                entry.result.join('，') || '未打印'
              }}</code>
            </li>
          </ol>
        </section>
      </div>
      <p class="explore-caption">
        受控模拟 · 示例代码供对照<span v-if="storageError">
          · 当前浏览器无法保存本次实验</span
        >
      </p>
    </div>
  </section>
</template>

<style scoped>
.interactive-lab,
.exploration {
  min-width: 0;
}
.exploration {
  container-type: inline-size;
  padding: clamp(0.5rem, 2vw, 1rem);
  border: 1px solid var(--color-border);
  border-radius: 0.9rem;
  background: color-mix(in srgb, var(--color-surface) 92%, #4f4272);
}
.explore-settings,
.explore-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.6rem;
  margin-block: 0 0.65rem;
}
.explore-settings label {
  display: grid;
  gap: 0.3rem;
  font-weight: 600;
  min-width: 0;
}
.explore-settings :is(input, select) {
  font: inherit;
  color: var(--color-text);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  border-radius: 0.4rem;
  padding: 0.3rem 0.55rem;
  max-width: 100%;
}
.explore-settings input {
  width: 6.5rem;
}
.explore-actions label {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
.explore-actions .button {
  min-height: 2.55rem;
}
.explore-actions .invoke {
  color: #f4f1ff;
  border-color: #7461b3;
  background: #332853;
}
.explore-actions .invoke:hover:not(:disabled) {
  background: #463568;
}
.explore-actions .invoke:active:not(:disabled) {
  background: #625092;
}
.explore-actions .invoke:disabled {
  opacity: 0.52;
}
.explore-status {
  border-inline-start: 2px solid #b5a7ff;
  padding: 0.2rem 0.55rem;
  overflow-wrap: anywhere;
}
.explore-views {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6rem;
}
.explore-source,
.explore-results > section {
  border: 1px solid var(--color-border);
  border-radius: 0.65rem;
  background: color-mix(in srgb, var(--color-surface) 83%, #111321);
  min-width: 0;
}
.explore-source {
  margin: 0;
  padding: 0.4rem;
  list-style: none;
  overflow: auto;
  max-height: 19rem;
  align-self: start;
}
.explore-source li {
  display: grid;
  grid-template-columns: 1.55rem max-content;
  align-items: baseline;
  min-width: max-content;
  line-height: 1.65;
  border-inline-start: 2px solid transparent;
}
.explore-source li[data-active='true'] {
  border-color: #b5a7ff;
  background: #362d51;
}
.explore-source li span {
  color: var(--color-text-muted);
  font-size: 0.75rem;
  text-align: center;
}
.explore-source code {
  white-space: pre;
}
.explore-results {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
  gap: 0.6rem;
  margin-top: 0.6rem;
}
.explore-results > section {
  padding: 0.65rem;
}
.explore-results h3 {
  margin: 0 0 0.45rem;
}
.explore-results p {
  margin: 0;
}
.explore-results small {
  font-weight: 400;
  color: var(--color-text-muted);
}
.latest-return code {
  color: #d8caff;
  font-weight: 700;
}
.console-output {
  display: block;
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}
.explore-history {
  margin: 0;
  padding-inline-start: 1.75rem;
  max-height: 6rem;
  overflow: auto;
}
.explore-history li {
  padding-inline-end: 0.35rem;
}
.explore-history code {
  float: inline-end;
}
.explore-caption {
  margin: 0.65rem 0 0;
  color: var(--color-text-muted);
  font-size: 0.8rem;
}
@container (min-width: 37rem) {
  .explore-views {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  }
  .explore-source {
    grid-column: 2;
    grid-row: 1;
  }
  .explore-views > :first-child {
    grid-column: 1;
    grid-row: 1;
    width: 100%;
  }
}
</style>
