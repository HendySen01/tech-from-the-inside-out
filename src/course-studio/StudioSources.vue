<script setup lang="ts">
import { computed, ref } from 'vue'
import type {
  knowledgeLibrary,
  KnowledgeAction,
  KnowledgeSettings,
} from '../../server/course-generation/knowledge-library'
import type { Reference } from '../../shared/studio-references'

export type LibraryView = Awaited<
  ReturnType<ReturnType<typeof knowledgeLibrary>['view']>
>
const props = defineProps<{
  library?: LibraryView
  settings: KnowledgeSettings
  references?: Reference[]
  disabled: boolean
  revision?: number
}>()
const emit = defineEmits<{ action: [action: KnowledgeAction] }>()
const url = ref('')
const filter = ref('')
const reviewExcerpts = ref<Record<string, string>>({})
const visible = computed(() =>
  (props.library?.sources ?? []).filter((source) =>
    `${source.title} ${source.url} ${source.excerpt}`
      .toLowerCase()
      .includes(filter.value.trim().toLowerCase()),
  ),
)
function groupByUrl<T extends { url: string; title: string }>(sources: T[]) {
  const groups = new Map<
    string,
    { url: string; title: string; versions: T[] }
  >()
  for (const source of sources) {
    if (!groups.has(source.url))
      groups.set(source.url, {
        url: source.url,
        title: source.title,
        versions: [],
      })
    groups.get(source.url)?.versions.push(source)
  }
  return [...groups.values()]
}
const visibleGroups = computed(() => groupByUrl(visible.value))
const citedGroups = computed(() => groupByUrl(props.references ?? []))
const time = (value: Date | string) => new Date(value).toLocaleString('zh-CN')
</script>

<template>
  <section class="studio-work studio-sources">
    <div class="studio-section-head">
      <h2>技术资料库</h2>
      <span
        >{{
          new Set(
            library?.sources
              .filter(({ linked }) => linked)
              .map(({ url }) => url),
          ).size
        }}
        条已关联</span
      >
    </div>
    <form
      class="studio-source-add"
      @submit.prevent="emit('action', { kind: 'source-add', url: url.trim() })"
    >
      <label
        >官方文档链接
        <input
          v-model="url"
          type="url"
          placeholder="https://tc39.es/ecma262/…"
          required
          maxlength="2048"
        />
      </label>
      <button type="submit" :disabled="disabled">添加链接</button>
      <button
        type="button"
        :disabled="disabled || settings.mode === 'off'"
        @click="emit('action', { kind: 'source-search', settings })"
      >
        {{ settings.mode === 'refresh' ? '重新检索' : '按需检索' }}
      </button>
    </form>
    <label
      >筛选资料<input
        v-model="filter"
        type="search"
        placeholder="标题、网址或摘要"
    /></label>
    <div v-if="revision" class="studio-source-record">
      <h3>v{{ revision }} 课件来源</h3>
      <p v-if="!references?.length" class="studio-hint">
        这个版本暂无资料库引用回执。
      </p>
      <ul v-else>
        <li v-for="group in citedGroups" :key="group.url">
          <a :href="group.url" target="_blank" rel="noopener noreferrer">{{
            group.title
          }}</a>
          <ul>
            <li v-for="source in group.versions" :key="source.id">
              <small
                >{{ time(source.fetchedAt) }} · {{ source.provider }} ·
                {{ source.fingerprint.slice(0, 12) }}</small
              >
            </li>
          </ul>
        </li>
      </ul>
    </div>
    <p v-if="!visible.length" class="studio-hint">当前没有匹配资料。</p>
    <article
      v-for="group in visibleGroups"
      :key="group.url"
      class="studio-source"
    >
      <div class="studio-section-head">
        <h3>
          <a :href="group.url" target="_blank" rel="noopener noreferrer">{{
            group.title
          }}</a>
        </h3>
        <span>{{ group.versions.length }} 个版本</span>
      </div>
      <small>{{ group.url }}</small>
      <details
        v-for="source in group.versions"
        :key="source.id"
        :open="group.versions.length === 1"
        class="studio-source-version"
      >
        <summary>
          {{ source.fetchedAt ? time(source.fetchedAt) : '待抓取' }} ·
          {{ source.provider === 'mock' ? '离线夹具' : source.provider }} ·
          {{ source.reviewedAt ? '已审核' : '待审核' }}
          <span v-if="source.linked"> · 已关联</span>
          <span v-if="source.selected"> · 参与生成</span>
        </summary>
        <p v-if="source.title !== group.title">{{ source.title }}</p>
        <p v-if="source.excerpt">{{ source.excerpt }}</p>
        <details
          v-if="source.excerpt && !source.reviewedAt"
          class="studio-details"
        >
          <summary>校订审核摘录</summary>
          <label>
            用于生成的知识摘要
            <textarea
              :value="reviewExcerpts[source.id] ?? source.excerpt"
              rows="4"
              maxlength="720"
              :disabled="disabled"
              @input="
                reviewExcerpts[source.id] = (
                  $event.target as HTMLTextAreaElement
                ).value
              "
            ></textarea>
          </label>
          <p class="studio-hint">审核后保存摘要，抓取原文指纹保持原值。</p>
        </details>
        <p class="studio-hint">
          <span v-if="source.fetchedAt">
            {{ source.fingerprint.slice(0, 12)
            }}{{ source.stale ? ' · 已过期' : '' }}</span
          >
        </p>
        <div class="studio-buttons">
          <button
            type="button"
            :disabled="disabled"
            @click="
              emit('action', {
                kind: 'source-select',
                id: source.id,
                selected: !source.selected,
              })
            "
          >
            {{
              source.selected
                ? '排除生成'
                : source.linked
                  ? '参与生成'
                  : '关联至本课'
            }}
          </button>
          <button
            v-if="source.linked"
            type="button"
            :disabled="disabled"
            @click="emit('action', { kind: 'source-refresh', id: source.id })"
          >
            刷新资料
          </button>
          <button
            v-if="source.excerpt && !source.reviewedAt"
            type="button"
            :disabled="
              disabled ||
              (reviewExcerpts[source.id] !== undefined &&
                reviewExcerpts[source.id].trim().length < 16)
            "
            @click="
              emit('action', {
                kind: 'source-review',
                id: source.id,
                excerpt: reviewExcerpts[source.id],
              })
            "
          >
            通过资料审核
          </button>
        </div>
      </details>
    </article>
    <details v-if="library?.retrievals.length" class="studio-details">
      <summary>检索记录</summary>
      <p
        v-for="{ id, receipt, createdAt } in library.retrievals"
        :key="id"
        class="studio-hint"
      >
        {{ time(createdAt) }} ·
        {{
          receipt.tool === 'search'
            ? '检索'
            : receipt.dispatched === false
              ? '抓取校验'
              : '抓取'
        }}
        · {{ receipt.error || receipt.status }} · {{ receipt.elapsedMs }} ms ·
        {{
          receipt.estimatedCny === null
            ? '费用未知'
            : '¥' + receipt.estimatedCny.toFixed(3)
        }}
        <span v-if="receipt.requestId"> · {{ receipt.requestId }}</span>
      </p>
    </details>
  </section>
</template>
