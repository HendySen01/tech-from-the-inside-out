<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import MemoryDiagram from '../components/MemoryDiagram.vue'
import UiIcon from '../components/UiIcon.vue'
import { presets, presetSource, type PresetId } from './simulation'

const presetIds = ['alias', 'copy', 'primitive'] as const
const selected = ref<PresetId>('alias')
const source = ref(presetSource(selected.value))
const step = ref(0)
const running = ref(false)
const lineNumbers = ref<HTMLElement>()
let timer: ReturnType<typeof setInterval> | undefined

const preset = computed(() => presets[selected.value])
const dirty = computed(() => source.value !== presetSource(selected.value))
const frame = computed(() => preset.value.frames[step.value - 1])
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
  if (finished.value) pause()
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

function reset() {
  pause()
  step.value = 0
  source.value = presetSource(selected.value)
  if (lineNumbers.value) lineNumbers.value.scrollTop = 0
}

function edit(event: Event) {
  const target = event.target as HTMLTextAreaElement
  pause()
  step.value = 0
  source.value = target.value
}

function syncLines(event: Event) {
  if (lineNumbers.value)
    lineNumbers.value.scrollTop = (
      event.target as HTMLTextAreaElement
    ).scrollTop
}

onUnmounted(pause)
</script>

<template>
  <header class="page-intro">
    <p class="eyebrow"><UiIcon name="playground" /> JAVASCRIPT WORKBENCH</p>
    <h1 id="project-title">代码实验室</h1>
    <p>逐行观察 JavaScript 的变量绑定、对象状态和控制台输出。</p>
  </header>

  <section class="panel lab" aria-label="JavaScript 实验工作区">
    <div class="lab-toolbar">
      <div class="preset-picker">
        <label for="lab-preset">教学预设</label>
        <select id="lab-preset" v-model="selected" @change="reset">
          <option v-for="id in presetIds" :key="id" :value="id">
            {{ presets[id].title }}
          </option>
        </select>
      </div>
      <div class="actions">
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

    <div class="lab-grid">
      <section class="lab-editor" aria-labelledby="editor-title">
        <div class="lab-panel-heading">
          <h2 id="editor-title"><UiIcon name="code" /> experiment.js</h2>
          <span class="mono muted">JavaScript</span>
        </div>
        <div class="editor-area">
          <div ref="lineNumbers" class="editor-lines" aria-hidden="true">
            <div
              v-for="number in source.split('\n').length"
              :key="number"
              :class="{ 'current-line': number === step }"
            >
              {{ number }}
            </div>
          </div>
          <textarea
            id="lab-editor"
            aria-labelledby="editor-title"
            aria-describedby="simulation-info"
            :value="source"
            spellcheck="false"
            autocomplete="off"
            autocapitalize="off"
            wrap="off"
            @input="edit"
            @scroll="syncLines"
            @keydown.ctrl.enter.prevent="toggleRun"
            @keydown.meta.enter.prevent="toggleRun"
          />
        </div>
      </section>

      <section class="lab-visual" aria-labelledby="visual-title">
        <div class="lab-panel-heading">
          <h2 id="visual-title"><UiIcon name="layers" /> 状态可视化</h2>
          <span class="mono muted"
            >{{ step }} / {{ preset.frames.length }} 步</span
          >
        </div>
        <div class="visual-body">
          <MemoryDiagram :frame="frame" />
          <p class="experiment-note" role="status">
            {{ frame?.note ?? '等待开始。' }}
          </p>
        </div>
      </section>

      <section class="lab-output" aria-labelledby="output-title">
        <div class="lab-panel-heading">
          <h2 id="output-title"><UiIcon name="playground" /> 控制台输出</h2>
          <span class="simulation-label">模拟结果</span>
        </div>
        <div class="console-body" role="status">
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
      <p id="simulation-info" :class="{ 'edit-warning': dirty }" role="status">
        {{
          dirty
            ? '编辑仅用于草稿。恢复预设后可继续受控模拟。'
            : '受控模拟 · 按所选预设展示状态，编辑区不执行 JavaScript。'
        }}
      </p>
      <span class="shortcut"
        ><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd> 运行或暂停</span
      >
    </div>
  </section>
</template>
