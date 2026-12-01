<script setup lang="ts">
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import { presets } from '../../shared/simulation'
import SimulationDiagram from '../components/SimulationDiagram.vue'
import LessonCode from './LessonCode.vue'
import LessonDisclosure from './LessonDisclosure.vue'
import RichText from './RichText.vue'

defineProps<{
  block: BlockOf<
    | 'explanation'
    | 'concept'
    | 'comparison'
    | 'code'
    | 'diagram'
    | 'analysis'
    | 'knowledge'
    | 'summary'
  >
  address: LessonAddress
}>()
</script>

<template>
  <template v-if="block.type === 'explanation' || block.type === 'concept'">
    <h3 v-if="block.title">{{ block.title }}</h3>
    <p v-for="(paragraph, index) in block.paragraphs" :key="index">
      <RichText :parts="paragraph" />
    </p>
    <ol v-if="block.type === 'concept' && block.steps" class="mechanism">
      <li v-for="(step, index) in block.steps" :key="index">
        <RichText :parts="step" />
      </li>
    </ol>
  </template>
  <template v-else-if="block.type === 'comparison'">
    <h3 v-if="block.title">{{ block.title }}</h3>
    <p v-if="block.cases.every((item) => !item.label)">
      <RichText :parts="block.cases.flatMap((item) => item.description)" />
    </p>
    <template v-else>
      <p v-for="(item, index) in block.cases" :key="index">
        <strong v-if="item.label">{{ item.label + ' ' }}</strong>
        <RichText :parts="item.description" />
      </p>
    </template>
  </template>
  <template v-else-if="block.type === 'code'">
    <h3 v-if="block.title">{{ block.title }}</h3>
    <LessonCode :sample="block.sample" />
  </template>
  <template v-else-if="block.type === 'diagram'">
    <h3>{{ block.title }}</h3>
    <SimulationDiagram
      :frame="presets[block.preset].frames[block.step]"
      :previous="presets[block.preset].frames[block.step - 1]"
    />
  </template>
  <LessonDisclosure
    v-else-if="block.type === 'analysis'"
    :content="block.disclosure"
  />
  <template v-else-if="block.type === 'knowledge'">
    <h3>{{ block.title }}</h3>
    <ul class="mechanism">
      <li v-for="(link, index) in block.links" :key="index">
        <a class="text-link" :href="'#' + link.lessonId">{{ link.label }}</a>
      </li>
    </ul>
  </template>
  <template v-else>
    <h3>{{ block.title }}</h3>
    <ul class="mechanism">
      <li v-for="(point, index) in block.points" :key="index">
        <RichText :parts="point" />
      </li>
    </ul>
  </template>
</template>
