<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import SimulationDiagram from '../components/SimulationDiagram.vue'
import UiIcon from '../components/UiIcon.vue'
import { learningTextLimit } from '../../shared/learning'
import { javascriptSourceLimit, startJavaScript } from '../javascript-runner'
import type { ConsoleEntry, RunResult } from '../javascript-runner-protocol'
import {
  presetIds,
  frameLine,
  presets,
  presetSource,
  type PresetId,
} from '../../shared/simulation'
import { useLearningScope } from './learning-scope'

const { sync } = useLearningScope()
const linkedPreset = presetIds.find(
  (id) => id === new URLSearchParams(location.search).get('preset'),
)
const selected = ref<PresetId>(linkedPreset ?? 'alias')
const guestSource = ref(presetSource(selected.value))
const source = computed(() => {
  if (!sync) return guestSource.value
  const draft = sync.current(`draft:${selected.value}`)
  return draft?.kind === 'draft' && draft.text !== null
    ? draft.text
    : presetSource(selected.value)
})
const lastRun = computed(
  () => sync?.records.value[`experiment:lab:${selected.value}`]?.output,
)
const step = ref(0)
const running = ref(false)
const mode = ref<'simulation' | 'javascript'>('simulation')
const isJavaScript = computed(() => mode.value === 'javascript')
const javascriptSource = ref<string>()
const editorSource = computed(() =>
  isJavaScript.value ? (javascriptSource.value ?? source.value) : source.value,
)
const numberedLines = computed(() => editorSource.value.split('\n').length)
const javascriptOutput = ref<ConsoleEntry[]>([])
const outputTruncated = ref(false)
const javascriptResult = ref<RunResult>()
const executing = ref(false)
let activeRun: ReturnType<typeof startJavaScript> | undefined
const executionStatus = computed(() => {
  if (executing.value) return '执行中…'
  switch (javascriptResult.value?.status) {
    case 'completed':
      return '执行完成。'
    case 'failed':
      return javascriptResult.value.detail || '执行异常。'
    case 'timed-out':
      return '执行超时，已终止。'
    case 'stopped':
      return '已终止执行。'
    case 'unavailable':
      return '隔离运行器未能启动，请重试。'
    default:
      return '等待执行。'
  }
})
const lineNumbers = ref<HTMLElement>()
const editor = ref<HTMLTextAreaElement>()
const editorScroll = ref(0)
const grid = ref<HTMLElement>()
const editorSize = ref(54)
const visualSize = ref(71)
let timer: ReturnType<typeof setInterval> | undefined

const splitters = [
  {
    axis: 'x',
    label: '调整编辑区宽度',
    value: editorSize,
    min: 33,
    max: 68,
    controls: 'lab-editor-pane',
  },
  {
    axis: 'y',
    label: '调整状态区高度',
    value: visualSize,
    min: 40,
    max: 78,
    controls: 'lab-visual-pane',
  },
] as const
type Splitter = (typeof splitters)[number]

function resize(splitter: Splitter, value: number) {
  splitter.value.value = Math.min(
    splitter.max,
    Math.max(splitter.min, Math.round(value)),
  )
}

function dragSplitter(splitter: Splitter, event: PointerEvent) {
  const bounds = grid.value?.getBoundingClientRect()
  if (!bounds) return
  const value =
    splitter.axis === 'x'
      ? (event.clientX - bounds.left) / bounds.width
      : (event.clientY - bounds.top) / bounds.height
  resize(splitter, value * 100)
}

function startDrag(splitter: Splitter, event: PointerEvent) {
  if (event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  handle.focus()
  handle.setPointerCapture(event.pointerId)
  dragSplitter(splitter, event)
}

function resizeWithKey(splitter: Splitter, event: KeyboardEvent) {
  const less = splitter.axis === 'x' ? 'ArrowLeft' : 'ArrowUp'
  const more = splitter.axis === 'x' ? 'ArrowRight' : 'ArrowDown'
  const current = splitter.value.value
  const values: Record<string, number> = {
    [less]: current - 4,
    [more]: current + 4,
    Home: splitter.min,
    End: splitter.max,
  }
  const value = values[event.key]
  if (typeof value !== 'number') return
  event.preventDefault()
  resize(splitter, value)
}

const preset = computed(() => presets[selected.value])
const dirty = computed(() => source.value !== presetSource(selected.value))
const frame = computed(() => preset.value.frames[step.value - 1])
const line = computed(() =>
  frame.value ? frameLine(frame.value, step.value - 1) : 0,
)
const finished = computed(() => step.value === preset.value.frames.length)
const runLabel = computed(() =>
  running.value
    ? '暂停'
    : finished.value
      ? '重新运行'
      : step.value
        ? '继续运行'
        : '运行模拟',
)

function pause() {
  clearInterval(timer)
  timer = undefined
  running.value = false
}

function advance() {
  if (dirty.value || finished.value) return
  step.value += 1
  if (finished.value) {
    pause()
    sync?.set({ kind: 'experiment', experiment: 'lab', preset: selected.value })
    recordPosition()
  }
}

function toggleRun() {
  if (dirty.value) return
  if (running.value) {
    pause()
    return
  }
  if (finished.value) step.value = 0
  running.value = true
  advance()
  if (running.value) timer = setInterval(advance, 650)
}

function resetPlayback() {
  pause()
  step.value = 0
  if (editor.value) editor.value.scrollTop = 0
  editorScroll.value = 0
  if (lineNumbers.value) lineNumbers.value.scrollTop = 0
}

function recordPosition() {
  if (sync?.ready.value)
    sync.set({
      kind: 'position',
      target: { page: 'playground', preset: selected.value },
    })
}

function selectPreset() {
  resetPlayback()
  guestSource.value = presetSource(selected.value)
  recordPosition()
}

function reset() {
  if (sync && dirty.value)
    sync.set({ kind: 'draft', preset: selected.value, text: null })
  selectPreset()
}

function edit(event: Event) {
  const target = event.target as HTMLTextAreaElement
  if (isJavaScript.value) {
    javascriptSource.value = target.value
    return
  }
  pause()
  step.value = 0
  if (sync) {
    sync.set({ kind: 'draft', preset: selected.value, text: target.value })
    recordPosition()
  } else {
    guestSource.value = target.value
  }
}

function syncLines(event: Event) {
  editorScroll.value = (event.target as HTMLTextAreaElement).scrollTop
  if (lineNumbers.value) lineNumbers.value.scrollTop = editorScroll.value
}

function changeMode() {
  resetPlayback()
  activeRun?.stop()
  activeRun = undefined
  executing.value = false
  if (isJavaScript.value && javascriptSource.value === undefined)
    javascriptSource.value = source.value
}

async function runJavaScript() {
  if (executing.value) return
  javascriptOutput.value = []
  outputTruncated.value = false
  javascriptResult.value = undefined
  executing.value = true
  const run = startJavaScript(
    editorSource.value,
    (entry) => javascriptOutput.value.push(entry),
    () => {
      outputTruncated.value = true
    },
  )
  activeRun = run
  const result = await run.result
  if (activeRun !== run) return
  javascriptResult.value = result
  activeRun = undefined
  executing.value = false
}

function runFromEditor() {
  if (isJavaScript.value) void runJavaScript()
  else toggleRun()
}

onUnmounted(() => {
  pause()
  activeRun?.stop()
  activeRun = undefined
})
if (sync) {
  watch(sync.ready, (ready) => {
    if (ready) recordPosition()
  })
  watch(source, () => {
    pause()
    step.value = 0
  })
}
</script>

<template>
  <header class="page-intro lab-intro">
    <p class="eyebrow"><UiIcon name="playground" /> JAVASCRIPT WORKBENCH</p>
    <h1 id="project-title">代码实验室</h1>
    <p>逐步观察教学预设，或在隔离环境中运行自己的 JavaScript。</p>
  </header>

  <section class="panel lab" aria-label="JavaScript 实验工作区">
    <div class="lab-toolbar">
      <div class="preset-picker">
        <label for="lab-mode">模式</label>
        <select id="lab-mode" v-model="mode" @change="changeMode">
          <option value="simulation">受控模拟</option>
          <option value="javascript">真实执行</option>
        </select>
      </div>
      <div v-if="!isJavaScript" class="preset-picker">
        <label for="lab-preset">教学预设</label>
        <select id="lab-preset" v-model="selected" @change="selectPreset">
          <option v-for="id in presetIds" :key="id" :value="id">
            {{ presets[id].title }}
          </option>
        </select>
      </div>
      <small v-if="!isJavaScript && lastRun" class="muted learning-result"
        >上次同步输出 <code>{{ lastRun }}</code></small
      >
      <div v-if="isJavaScript" class="actions">
        <button
          class="button primary"
          type="button"
          :disabled="executing"
          @click="runJavaScript"
        >
          <UiIcon name="play" />执行代码
        </button>
        <button
          class="button"
          type="button"
          :disabled="!executing"
          @click="activeRun?.stop()"
        >
          终止执行
        </button>
      </div>
      <div v-else class="actions">
        <button
          type="button"
          class="button primary"
          :disabled="dirty"
          @click="toggleRun"
        >
          <UiIcon :name="running ? 'pause' : 'play'" />{{ runLabel }}
        </button>
        <button
          type="button"
          class="button"
          :disabled="dirty || running || finished"
          @click="advance"
        >
          <UiIcon name="step" />单步
        </button>
        <button type="button" class="button" @click="reset">
          <UiIcon name="reset" />{{ dirty ? '恢复预设' : '重置' }}
        </button>
      </div>
    </div>

    <div
      ref="grid"
      class="lab-grid"
      :class="{ 'lab-grid-javascript': isJavaScript }"
      :style="{
        '--editor-size': editorSize + '%',
        '--visual-size': visualSize + '%',
      }"
    >
      <section
        id="lab-editor-pane"
        class="lab-editor"
        aria-labelledby="editor-title"
      >
        <div class="lab-panel-heading">
          <h2 id="editor-title"><UiIcon name="code" /> experiment.js</h2>
          <span class="mono muted">JavaScript</span>
        </div>
        <div class="editor-area">
          <div
            v-if="step"
            class="execution-highlight"
            aria-hidden="true"
            :style="{ '--step-offset': (line - 1) * 25 - editorScroll + 'px' }"
          />
          <div ref="lineNumbers" class="editor-lines" aria-hidden="true">
            <div v-if="isJavaScript" class="javascript-line-numbers">
              {{
                Array.from({ length: numberedLines }, (_, i) => i + 1).join(
                  '\n',
                )
              }}
            </div>
            <div
              v-for="number in isJavaScript ? 0 : numberedLines"
              :key="number"
              :class="{ 'current-line': number === line }"
            >
              {{ number }}
            </div>
          </div>
          <textarea
            id="lab-editor"
            ref="editor"
            aria-labelledby="editor-title"
            aria-describedby="simulation-info"
            :value="editorSource"
            :maxlength="
              isJavaScript
                ? javascriptSourceLimit
                : sync
                  ? learningTextLimit
                  : undefined
            "
            spellcheck="false"
            autocomplete="off"
            autocapitalize="off"
            wrap="off"
            @input="edit"
            @scroll="syncLines"
            @keydown.ctrl.enter.prevent="runFromEditor"
            @keydown.meta.enter.prevent="runFromEditor"
          />
        </div>
      </section>

      <div
        v-for="splitter in isJavaScript ? splitters.slice(0, 1) : splitters"
        :key="splitter.axis"
        class="lab-splitter"
        :class="`lab-splitter-${splitter.axis}`"
        role="separator"
        tabindex="0"
        :aria-orientation="splitter.axis === 'x' ? 'vertical' : 'horizontal'"
        :aria-label="splitter.label"
        :aria-controls="splitter.controls"
        :aria-valuemin="splitter.min"
        :aria-valuemax="splitter.max"
        :aria-valuenow="splitter.value.value"
        @pointerdown="startDrag(splitter, $event)"
        @pointermove="
          ($event.currentTarget as HTMLElement).hasPointerCapture(
            $event.pointerId,
          ) && dragSplitter(splitter, $event)
        "
        @keydown="resizeWithKey(splitter, $event)"
      />

      <section
        v-if="!isJavaScript"
        id="lab-visual-pane"
        class="lab-visual"
        aria-labelledby="visual-title"
      >
        <div class="lab-panel-heading">
          <h2 id="visual-title"><UiIcon name="layers" /> 状态可视化</h2>
          <span class="mono muted"
            >{{ step }} / {{ preset.frames.length }} 步</span
          >
        </div>
        <div class="visual-body">
          <SimulationDiagram
            :frame="frame"
            :previous="preset.frames[step - 2]"
          />
          <p class="experiment-note" role="status">
            {{ frame ? `第 ${line} 行 · ${frame.note}` : '等待开始。' }}
          </p>
        </div>
      </section>

      <section class="lab-output" aria-labelledby="output-title">
        <div class="lab-panel-heading">
          <h2 id="output-title"><UiIcon name="playground" /> 控制台输出</h2>
          <span class="simulation-label">{{
            isJavaScript ? '真实执行' : '模拟结果'
          }}</span>
        </div>
        <div v-if="isJavaScript" class="console-body javascript-console">
          <p class="javascript-status" role="status">{{ executionStatus }}</p>
          <p
            v-for="(entry, index) in javascriptOutput"
            :key="index"
            class="javascript-entry"
          >
            <strong>{{ entry.level }}</strong> {{ entry.text }}
          </p>
          <p v-if="outputTruncated">已达到输出上限，其余输出已省略。</p>
        </div>
        <div v-else class="console-body" role="status">
          <p v-if="frame?.output" class="console-result">
            <span aria-hidden="true">›</span> {{ frame.output }}
          </p>
          <p v-else>
            {{ step ? '运行到 console.log 时会在此显示结果。' : '暂无输出。' }}
          </p>
        </div>
      </section>
    </div>

    <div class="lab-footer">
      <p v-if="isJavaScript" id="simulation-info">
        隔离执行 · 支持同步 JavaScript 和
        console。每次重建环境，运行代码和输出保留在当前页面。
      </p>
      <p
        v-else
        id="simulation-info"
        :class="{ 'edit-warning': dirty }"
        role="status"
      >
        {{
          dirty
            ? '草稿不会参与模拟。恢复预设后可继续。'
            : '受控模拟 · 只播放预设。编辑草稿不会参与执行。'
        }}
      </p>
      <span class="shortcut"
        ><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd>
        {{ isJavaScript ? '执行代码' : '运行或暂停' }}</span
      >
    </div>
  </section>
</template>
