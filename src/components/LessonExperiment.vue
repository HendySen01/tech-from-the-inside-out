<script setup lang="ts">
import { computed, ref } from 'vue'
import MemoryDiagram from './MemoryDiagram.vue'
import UiIcon from './UiIcon.vue'
import { presets, type PresetId } from '../preview/simulation'

const props = defineProps<{
  title: string
  modes: [PresetId, ...PresetId[]]
  prompt: string
}>()
const selected = ref<PresetId>(props.modes[0])
const step = ref(0)
const preset = computed(() => presets[selected.value])
const frame = computed(() => preset.value.frames[step.value])
const nextLine = computed(() => preset.value.lines[step.value + 1])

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
        <h3>{{ title }}</h3>
        <p>{{ prompt }}</p>
      </div>
      <span class="simulation-label">受控模拟</span>
    </div>
    <div
      v-if="modes.length > 1"
      class="experiment-modes"
      role="group"
      :aria-label="title"
    >
      <button
        v-for="id in modes"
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
    <div class="actions">
      <button
        class="button primary"
        type="button"
        :disabled="!nextLine"
        @click="step += 1"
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
