<script setup lang="ts">
import { computed, ref } from 'vue'
import MemoryDiagram from './MemoryDiagram.vue'
import UiIcon from './UiIcon.vue'
import { presets, type PresetId } from '../../shared/simulation'
import { experiments, labLessons } from '../../shared/learning'
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import { useLearningScope } from '../preview/learning-scope'
import { workspaceLesson } from '../teaching/activity'

const props = defineProps<{
  block: BlockOf<'experiment'>
  address: LessonAddress
}>()
const lesson = workspaceLesson(props.address)
const experiment = Object.keys(experiments).find(
  (id): id is Exclude<keyof typeof experiments, 'lab'> =>
    id === props.block.experimentId && id !== 'lab',
)
const { sync } = useLearningScope()
const selected = ref<PresetId>(props.block.modes[0])
const step = ref(0)
const preset = computed(() => presets[selected.value])
const frame = computed(() => preset.value.frames[step.value])
const nextLine = computed(() => preset.value.lines[step.value + 1])
const lastRun = computed(() =>
  lesson && experiment && labLessons[selected.value] === lesson
    ? sync?.records.value[`experiment:${experiment}:${selected.value}`]?.output
    : undefined,
)

function advance() {
  step.value += 1
  if (
    !nextLine.value &&
    sync &&
    lesson &&
    experiment &&
    labLessons[selected.value] === lesson &&
    (experiments[experiment] as readonly PresetId[]).includes(selected.value)
  ) {
    sync.set({
      kind: 'experiment',
      experiment,
      preset: selected.value,
    })
    if (sync.ready.value)
      sync.set({
        kind: 'position',
        target: { page: 'classroom', lesson },
      })
  }
}

function select(id: PresetId) {
  if (selected.value === id) return
  selected.value = id
  step.value = 0
}
</script>

<template>
  <div class="experiment">
    <div class="experiment-heading">
      <div>
        <h3>{{ block.title }}</h3>
        <p>{{ block.prompt }}</p>
      </div>
      <span class="simulation-label">受控模拟</span>
    </div>
    <div
      v-if="block.modes.length > 1"
      class="experiment-modes"
      role="group"
      :aria-label="block.title"
    >
      <button
        v-for="id in block.modes"
        :key="id"
        type="button"
        class="button"
        :aria-pressed="selected === id"
        @click="select(id)"
      >
        {{ presets[id].title }}
      </button>
    </div>
    <div class="experiment-workspace">
      <figure class="code-figure">
        <figcaption>
          <UiIcon name="code" /> experiment.js <span>JavaScript</span>
        </figcaption>
        <pre
          tabindex="0"
          aria-label="实验示例代码"
        ><code><span v-for="(line, index) in preset.lines" :key="index" class="code-row" :class="{ 'active-code-row': index === step }" :aria-current="index === step ? 'step' : undefined"><span aria-hidden="true">{{ index + 1 }}</span>{{ line }}</span></code></pre>
      </figure>
      <MemoryDiagram :frame="frame" :previous="preset.frames[step - 1]" />
    </div>
    <div class="experiment-state" role="status">
      <p class="experiment-note">
        第 {{ step + 1 }} / {{ preset.frames.length }} 行 · {{ frame?.note }}
      </p>
      <p v-if="frame?.output" class="console-result">
        输出 <code>{{ frame.output }}</code>
      </p>
    </div>
    <p v-if="lastRun" class="muted learning-result">
      上次同步输出 <code>{{ lastRun }}</code>
    </p>
    <div class="actions">
      <button
        class="button primary"
        type="button"
        :disabled="!nextLine"
        @click="advance"
      >
        <UiIcon name="step" />执行下一行
      </button>
      <button
        class="button"
        type="button"
        :disabled="step === 0"
        @click="step = 0"
      >
        <UiIcon name="reset" />重置实验
      </button>
    </div>
  </div>
</template>
