<script setup lang="ts">
import { shallowRef } from 'vue'
import type { BlockOf } from '../../shared/teaching/schema'

defineProps<{ block: BlockOf<'value-classifier'> }>()

// The classifier displays curated examples and never evaluates source text.
const branches = [
  {
    name: '原始值 · 7 种类型',
    tone: 'primitive',
    examples: [
      {
        label: '数字',
        source: '42',
        type: 'Number',
        tag: 'number',
        note: '42 是数值。选中字符串，比较带引号的 "42"。',
      },
      {
        label: '字符串',
        source: '"42"',
        type: 'String',
        tag: 'string',
        note: '引号里的 42 是文本。表单的文本输入常以字符串交给程序。',
      },
      {
        label: '布尔值',
        source: 'true',
        type: 'Boolean',
        tag: 'boolean',
        note: '布尔值只有 true 和 false，适合表示检查通过或未通过。',
      },
      {
        label: 'undefined',
        source: 'undefined',
        type: 'Undefined',
        tag: 'undefined',
        note: '读取普通对象上不存在的属性，通常会得到 undefined。',
      },
      {
        label: 'null',
        source: 'null',
        type: 'Null',
        tag: 'object',
        note: 'null 是 Null 类型唯一的值。typeof 的历史规则给它 "object" 标签。',
      },
      {
        label: 'BigInt',
        source: '42n',
        type: 'BigInt',
        tag: 'bigint',
        note: '整数写法末尾的 n 表示 BigInt，可精确表示很大的整数。',
      },
      {
        label: 'Symbol',
        source: 'Symbol("tag")',
        type: 'Symbol',
        tag: 'symbol',
        note: '每次调用 Symbol("tag") 都会创建一个独立的 Symbol，可用作对象属性键。',
      },
    ],
  },
  {
    name: '对象值 · Object',
    tone: 'object',
    examples: [
      {
        label: '数组',
        source: '[2, 4]',
        type: 'Object',
        tag: 'object',
        note: '数组属于 Object。要判断一个值是不是数组，可以用 Array.isArray(value)。',
      },
      {
        label: '普通对象',
        source: '{ count: 2 }',
        type: 'Object',
        tag: 'object',
        note: '这个对象用有名字的属性 count 保存数量。它和数组得到相同的 typeof 标签。',
      },
      {
        label: '函数',
        source: '() => 2',
        type: 'Object',
        tag: 'function',
        note: '函数是可调用的对象。typeof 用独立的 "function" 标签标出它。',
      },
    ],
  },
]

const selected = shallowRef(branches[0].examples[0])
</script>

<template>
  <h2>{{ block.title }}</h2>
  <p>{{ block.prompt }}</p>
  <div class="classifier">
    <p class="tree-root path-active">JavaScript 的值</p>
    <ul class="classifier-branches" aria-label="JavaScript 类型分类树">
      <li v-for="branch in branches" :key="branch.name" :class="branch.tone">
        <p
          class="tree-branch"
          :class="{ 'path-active': branch.examples.includes(selected) }"
        >
          {{ branch.name }}
        </p>
        <ul class="classifier-options">
          <li
            v-for="example in branch.examples"
            :key="example.label"
            :class="{ 'path-active': selected === example }"
          >
            <button
              type="button"
              class="button"
              :aria-pressed="selected === example"
              @click="selected = example"
            >
              <span>
                {{ example.label }}
                <small
                  v-if="
                    branch.tone === 'primitive' &&
                    example.label.toLowerCase() !== example.type.toLowerCase()
                  "
                  >{{ example.type }}</small
                >
              </span>
              <code>{{ example.source }}</code>
            </button>
          </li>
        </ul>
      </li>
    </ul>
    <div class="classifier-result" role="status" aria-atomic="true">
      <dl>
        <div>
          <dt>示例值</dt>
          <dd>
            <code>{{ selected.source }}</code>
          </dd>
        </div>
        <div>
          <dt>语言类型</dt>
          <dd>
            <code>{{ selected.type }}</code>
          </dd>
        </div>
        <div>
          <dt><code>typeof</code> 返回的字符串</dt>
          <dd>
            <code>"{{ selected.tag }}"</code>
          </dd>
        </div>
      </dl>
      <p>{{ selected.note }}</p>
    </div>
  </div>
</template>

<style scoped>
.classifier {
  margin-top: 12px;
  padding: clamp(12px, 2.2vw, 22px);
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
}
.tree-root,
.tree-branch {
  border: 1px solid var(--color-border);
  border-radius: 6px;
  padding: 5px 9px;
  font-size: 0.83rem;
  font-weight: 650;
}
.tree-root {
  width: fit-content;
  margin: 0 auto;
}
.classifier-branches {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 12px;
  margin: 0;
  padding: 14px 0 0;
  list-style: none;
  position: relative;
}
.classifier-branches::before {
  content: '';
  position: absolute;
  height: 14px;
  left: 50%;
  top: 0;
  border-left: 1px solid var(--color-accent);
}
.classifier-branches > li {
  min-width: 0;
  border-top: 1px solid var(--color-border);
  padding-top: 6px;
}
.classifier-branches > li:has(.tree-branch.path-active),
.path-active {
  border-color: var(--color-accent);
}
.tree-branch {
  margin: 0;
}
.classifier-options {
  display: grid;
  gap: 4px;
  list-style: none;
  padding: 0;
  margin: 0 0 0 10px;
  border-left: 1px solid var(--color-border);
}
.classifier-options > li {
  position: relative;
  padding-left: 12px;
}
.classifier-options > li::before {
  content: '';
  position: absolute;
  width: 12px;
  left: 0;
  top: 50%;
  border-top: 1px solid var(--color-border);
}
.classifier-options > li.path-active::before {
  border-color: var(--color-accent);
}
.classifier-options .button {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  min-height: 34px;
  padding: 4px 9px;
  font-size: 0.8rem;
}
.classifier-options small {
  color: var(--color-text-muted);
}
.classifier-options .button[aria-pressed='true'],
.tree-root.path-active,
.tree-branch.path-active {
  border-color: var(--color-accent);
  background: #30284b;
  color: #f1eaff;
}
.classifier-result {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid var(--color-line);
  border-radius: 8px;
  background: var(--color-background);
}
dl {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
}
dl > div {
  padding: 6px;
  border-radius: 5px;
  background: #30284b;
}
dt {
  color: var(--color-text-muted);
  font-size: 0.75rem;
}
dd {
  margin: 3px 0 0;
  color: #e0d4fd;
  font-size: 0.92rem;
  overflow-wrap: anywhere;
}
.classifier-result p {
  margin-top: 8px;
  color: var(--color-text-muted);
  font-size: 0.83rem;
}
@media (max-width: 560px) {
  .classifier-branches {
    grid-template-columns: minmax(0, 1fr);
  }
  .tree-root {
    margin-left: 0;
  }
  .classifier-branches::before {
    left: 12px;
  }
}
</style>
