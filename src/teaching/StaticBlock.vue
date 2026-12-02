<script setup lang="ts">
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import { presets } from '../../shared/simulation'
import SimulationDiagram from '../components/SimulationDiagram.vue'
import { useLearningScope } from '../preview/learning-scope'
import LessonCode from './LessonCode.vue'
import LessonDisclosure from './LessonDisclosure.vue'
import RichText from './RichText.vue'

const { lessonUrl } = useLearningScope()

defineProps<{
  block: BlockOf<
    | 'explanation'
    | 'concept'
    | 'comparison'
    | 'comparison-table'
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
    <h2 v-if="block.title">{{ block.title }}</h2>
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
    <h2 v-if="block.title">{{ block.title }}</h2>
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
  <template v-else-if="block.type === 'comparison-table'">
    <h2 :id="address.lessonId + '--' + block.id + '-title'">
      {{ block.title }}
    </h2>
    <table
      class="lesson-comparison"
      :aria-labelledby="address.lessonId + '--' + block.id + '-title'"
    >
      <thead>
        <tr>
          <th v-for="heading in block.headings" :key="heading" scope="col">
            {{ heading }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="([label, first, second], index) in block.rows" :key="index">
          <th scope="row"><RichText :parts="label" /></th>
          <td><RichText :parts="first" /></td>
          <td><RichText :parts="second" /></td>
        </tr>
      </tbody>
    </table>
  </template>
  <template v-else-if="block.type === 'code'">
    <h2 v-if="block.title">{{ block.title }}</h2>
    <LessonCode :sample="block.sample" />
  </template>
  <template v-else-if="block.type === 'diagram'">
    <h2>{{ block.title }}</h2>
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
    <h2>{{ block.title }}</h2>
    <ul class="mechanism">
      <li v-for="(link, index) in block.links" :key="index">
        <a class="text-link" :href="lessonUrl(link.lessonId)">{{
          link.label
        }}</a>
      </li>
    </ul>
  </template>
  <template v-else>
    <h2>{{ block.title }}</h2>
    <ul class="mechanism">
      <li v-for="(point, index) in block.points" :key="index">
        <RichText :parts="point" />
      </li>
    </ul>
  </template>
</template>
