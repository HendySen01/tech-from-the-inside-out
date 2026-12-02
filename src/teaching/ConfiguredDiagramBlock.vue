<script setup lang="ts">
import type { BlockOf } from '../../shared/teaching/schema'
import ConfiguredGraph from './ConfiguredGraph.vue'

defineProps<{ block: BlockOf<'configured-diagram'> }>()
</script>

<template>
  <h2>{{ block.title }}</h2>
  <ConfiguredGraph :graph="block.graph" />
</template>
