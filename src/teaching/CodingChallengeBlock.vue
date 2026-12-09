<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef } from 'vue'
import {
  codingLearningChange,
  codingProgress,
  learningCourse,
  learningKey,
  lessonIds,
  type CodingLearningChange,
  type CodingProgress,
} from '../../shared/learning'
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import { useLearningScope } from '../preview/learning-scope'
import CodingChallenge from './CodingChallenge.vue'

const { block, address } = defineProps<{
  block: BlockOf<'coding-challenge'>
  address: LessonAddress
}>()
const { storageKey, sync, transient } = useLearningScope()
const edition: CodingLearningChange['edition'] = address.draftRevision
  ? { kind: 'draft', revision: address.draftRevision }
  : address.released
    ? { kind: 'release', revision: address.course.version }
    : { kind: 'bundled' }

const identity = {
  kind: 'coding-challenge',
  block: block.id,
  version: block.version,
  lesson: lessonIds.find((id) => id === address.lessonId),
  edition,
} as const
const validated = codingLearningChange.safeParse({
  ...identity,
  progress: { source: '', summary: null },
})
const activity = validated.data
const account =
  activity &&
  (address.draftRevision ||
    (address.course.id === learningCourse.course &&
      (address.released || address.course.version === learningCourse.version)))
    ? sync
    : undefined
const key = activity && learningKey(activity)
const activityKey = [
  'coding.v1',
  address.course.id,
  address.course.version,
  address.lessonId,
  block.id,
  block.version,
  key,
].join('.')
const localKey = storageKey(activityKey)
const local = shallowRef<CodingProgress>()
const guest = shallowRef<CodingProgress>()
const storageWarning = shallowRef(false)
const guestKey = 'inside-out.preview.' + activityKey
const supportedGuestImport = Boolean(key && account && edition.kind !== 'draft')
const importing = shallowRef(false)

function restore(key: string) {
  try {
    return codingProgress.safeParse(
      JSON.parse(localStorage.getItem(key) ?? 'null'),
    ).data
  } catch {
    return undefined
  }
}

function loadLocal() {
  if (!account && !transient) local.value = restore(localKey)
  if (supportedGuestImport) guest.value = restore(guestKey)
}
loadLocal()
function onStorage(event: StorageEvent) {
  if (event.key === localKey || event.key === guestKey) loadLocal()
}
onMounted(() => window.addEventListener('storage', onStorage))
onUnmounted(() => window.removeEventListener('storage', onStorage))

const progress = computed(() => {
  if (!account || !key) return local.value
  const record = account.current(key)
  return record?.kind === 'coding-challenge' ? record.progress : undefined
})

function update(value: CodingProgress) {
  if (account && activity) {
    account.set({ ...activity, progress: value })
    return
  }
  local.value = value
  if (transient) return
  try {
    localStorage.setItem(localKey, JSON.stringify(value))
    storageWarning.value = false
  } catch {
    storageWarning.value = true
  }
}

async function importGuest() {
  if (!account || !activity || !guest.value) return
  importing.value = true
  try {
    await account.importLegacy([{ ...activity, progress: guest.value }])
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <button
    v-if="supportedGuestImport && guest && !progress"
    class="button"
    type="button"
    :disabled="!account?.ready.value || importing"
    @click="importGuest"
  >
    导入访客编程草稿
  </button>
  <CodingChallenge
    :challenge="block.challenge"
    :progress="progress"
    :managed="true"
    @progress="update"
  />
  <p v-if="storageWarning" role="status">
    当前输入仍在页面中，浏览器未保存草稿。
  </p>
</template>
