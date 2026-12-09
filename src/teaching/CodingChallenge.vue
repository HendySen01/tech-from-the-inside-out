<script setup lang="ts">
import type { CodingProgress } from '../../shared/learning'
import { computed, onUnmounted, ref, toRaw, useId } from 'vue'
import type { CodingChallenge } from '../../shared/teaching/coding-challenge'
import JavaScriptConsole from '../components/JavaScriptConsole.vue'
import LabCodeEditor from '../components/LabCodeEditor.vue'
import UiIcon from '../components/UiIcon.vue'
import { javascriptSourceLimit, startJavaScript } from '../javascript-runner'
import type {
  ConsoleEntry,
  RunResult,
  TestCaseResult,
} from '../javascript-runner-protocol'

const props = defineProps<{
  challenge: CodingChallenge
  progress?: CodingProgress
  managed?: boolean
}>()
const emit = defineEmits<{ progress: [value: CodingProgress] }>()
const uid = useId()
const local = ref<CodingProgress>()
const progress = computed(() => (props.managed ? props.progress : local.value))
const source = computed(() => progress.value?.source ?? props.challenge.starter)
const summary = computed(() => progress.value?.summary)
const statusLabel = computed(() => {
  if (!summary.value) return '未尝试'
  if (summary.value.passed === summary.value.total) return '全部通过'
  return summary.value.passed ? '部分通过' : '已尝试'
})
function save(value: CodingProgress) {
  if (props.managed) emit('progress', value)
  else local.value = value
}
function edit(source: string) {
  invalidated.value = submitted.value !== undefined
  save({ source, summary: null })
}
const editor = ref<InstanceType<typeof LabCodeEditor>>()
const resultsHeading = ref<HTMLElement>()
const entries = ref<ConsoleEntry[]>([])
const outcomes = ref(new Map<string, TestCaseResult>())
const truncated = ref(false)
const result = ref<RunResult>()
const submitted = ref<string>()
const invalidated = ref(false)
const stale = computed(
  () =>
    invalidated.value ||
    (submitted.value !== undefined && submitted.value !== source.value),
)
const action = ref<'code' | 'tests'>()
const executing = ref(false)
let active: ReturnType<typeof startJavaScript> | undefined
const modeLabel = {
  complete: '代码补全',
  repair: 'Bug 修复',
  implement: '独立实现',
}
const caseLabels = { normal: '正常', boundary: '边界', pitfall: '易错' }
const outcomeLabels = {
  passed: '通过',
  failed: '失败',
  error: '运行异常',
  'timed-out': '超时',
}
const passed = computed(
  () =>
    [...outcomes.value.values()].filter((item) => item.status === 'passed')
      .length,
)
const total = computed(() => props.challenge.plan.tests.length)
const caseIssue = computed(
  () =>
    [...outcomes.value.values()].find(({ status }) => status === 'timed-out') ??
    [...outcomes.value.values()].find(({ status }) => status === 'error'),
)
const incomplete = computed(
  () => Boolean(caseIssue.value) || result.value?.status !== 'completed',
)
const feedback = computed(() => {
  if (stale.value || executing.value || !result.value) return undefined
  const tests = action.value === 'tests'
  const unfinished = tests ? '测试未完成。' : ''
  switch (result.value.status) {
    case 'stopped':
      return `已主动停止。${unfinished}`
    case 'unavailable':
      return `隔离运行器不可用，可重新运行。${unfinished}`
    case 'timed-out':
      return `执行超时。${unfinished}检查循环或递归是否能结束。`
    case 'failed':
      return result.value.detail?.startsWith('SyntaxError:')
        ? `语法错误。${unfinished}检查括号、引号及函数声明。`
        : `运行异常。${unfinished}查看原始错误，检查涉及的值和调用。`
    case 'completed':
      if (!tests) return undefined
      if (caseIssue.value?.status === 'timed-out')
        return '有用例超时，部分断言未完成。检查循环或递归是否能结束。'
      if (caseIssue.value?.status === 'error')
        return '有用例出现运行异常，部分断言未完成。查看原始错误，检查涉及的值和调用。'
      return passed.value === total.value
        ? '全部测试通过。'
        : '有断言未通过。对照用例的预期结果和实际结果。'
    default:
      return undefined
  }
})
const status = computed(() => {
  if (executing.value)
    return action.value === 'tests' ? '测试运行中…' : '代码运行中…'
  switch (result.value?.status) {
    case 'completed':
      return action.value === 'tests' ? '测试运行结束。' : '代码运行结束。'
    case 'failed':
      return result.value.detail ?? '运行异常。'
    case 'timed-out':
      return action.value === 'tests'
        ? '整组测试超时，已终止。'
        : '代码运行超时，已终止。'
    case 'stopped':
      return '已取消。'
    case 'unavailable':
      return '隔离运行器不可用，请重试。'
    default:
      return '等待运行。'
  }
})

function clearResults() {
  entries.value = []
  outcomes.value.clear()
  truncated.value = false
  result.value = undefined
  submitted.value = undefined
  invalidated.value = false
  action.value = undefined
}

async function run(mode: 'code' | 'tests') {
  if (executing.value) return
  clearResults()
  action.value = mode
  const submittedSource = source.value
  submitted.value = submittedSource
  if (mode === 'tests' && summary.value)
    save({ source: submittedSource, summary: null })
  executing.value = true
  const execution = startJavaScript(
    mode === 'code'
      ? source.value
      : { source: source.value, plan: toRaw(props.challenge.plan) },
    (entry) => entries.value.push(entry),
    () => {
      truncated.value = true
    },
    (item) => {
      outcomes.value.set(item.id, item)
    },
  )
  active = execution
  const completed = await execution.result
  if (active !== execution) return
  active = undefined
  executing.value = false
  result.value = completed
  if (mode === 'tests' && !stale.value && !incomplete.value)
    save({
      source: submittedSource,
      summary: { passed: passed.value, total: total.value },
    })
}

function showResults() {
  resultsHeading.value?.focus({ preventScroll: true })
  resultsHeading.value?.scrollIntoView({ block: 'start' })
}

function reset(nextSource: string) {
  active?.stop()
  active = undefined
  executing.value = false
  clearResults()
  edit(nextSource)
}

function restoreStarter() {
  reset(props.challenge.starter)
  editor.value?.resetScroll()
}

onUnmounted(() => {
  active?.stop()
  active = undefined
})
</script>

<template>
  <article class="challenge panel" :aria-labelledby="uid + '-title'">
    <header class="challenge-intro">
      <p class="eyebrow">
        {{ challenge.module }} · {{ modeLabel[challenge.mode] }}
      </p>
      <h2 :id="uid + '-title'">{{ challenge.title }}</h2>
      <p>{{ challenge.objective }}</p>
      <p :id="uid + '-task'">{{ challenge.task }}</p>
    </header>

    <div class="lab-toolbar challenge-toolbar">
      <div class="actions">
        <button
          class="button"
          type="button"
          :disabled="executing"
          @click="run('code')"
        >
          <UiIcon name="play" />运行代码
        </button>
        <button
          class="button primary"
          type="button"
          :disabled="executing"
          @click="run('tests')"
        >
          {{ action === 'tests' && result ? '重新测试' : '运行测试' }}
        </button>
        <button
          class="button"
          type="button"
          :disabled="!executing"
          @click="active?.stop()"
        >
          停止
        </button>
        <button
          class="button"
          type="button"
          :disabled="!summary && !action"
          @click="reset(source)"
        >
          重做
        </button>
        <button class="button" type="button" @click="restoreStarter">
          <UiIcon name="reset" />恢复起始代码
        </button>
        <button
          class="button challenge-jump"
          type="button"
          :aria-controls="uid + '-results'"
          @click="showResults"
        >
          查看测试结果
        </button>
      </div>
      <div class="challenge-feedback" role="status" aria-atomic="true">
        <p v-if="feedback">{{ feedback }}</p>
      </div>
    </div>

    <div class="challenge-grid">
      <section class="lab-editor" :aria-labelledby="uid + '-editor'">
        <div class="lab-panel-heading">
          <h2 :id="uid + '-editor'"><UiIcon name="code" /> solution.js</h2>
          <span class="mono muted">JavaScript</span>
        </div>
        <LabCodeEditor
          :id="uid + '-source'"
          ref="editor"
          :labelledby="uid + '-editor'"
          :describedby="uid + '-task'"
          :source="source"
          :limit="javascriptSourceLimit"
          plain-numbers
          @edit="edit"
          @run="run('code')"
        />
      </section>

      <section
        :id="uid + '-results'"
        class="challenge-results"
        :aria-labelledby="uid + '-tests'"
      >
        <div class="lab-panel-heading">
          <h2 :id="uid + '-tests'" ref="resultsHeading" tabindex="-1">
            测试结果
          </h2>
          <span class="mono" role="status">
            <template v-if="stale">待重新测试</template>
            <template v-else-if="action === 'tests'">
              {{
                executing ? '运行中' : incomplete ? '测试未完成' : statusLabel
              }}
              · {{ passed }} / {{ total }} 通过
            </template>
            <template v-else-if="summary">
              {{ statusLabel }} · {{ summary.passed }} / {{ total }} 通过
            </template>
            <template v-else>未尝试</template>
          </span>
        </div>
        <p v-if="stale" class="challenge-stale">
          代码已修改，上次结果已失效。请重新测试。
        </p>
        <p v-else-if="summary && action !== 'tests'" class="challenge-stale">
          已保存通过数量。重新运行测试可查看各用例结果。
        </p>
        <ul class="challenge-cases">
          <li v-for="test in challenge.plan.tests" :key="test.id">
            <div class="challenge-case-title">
              <span
                >{{ test.title }}
                <small class="muted">{{
                  caseLabels[test.category]
                }}</small></span
              >
              <strong :data-status="outcomes.get(test.id)?.status">
                {{
                  outcomes.get(test.id)
                    ? outcomeLabels[outcomes.get(test.id)!.status]
                    : '未运行'
                }}
              </strong>
            </div>
            <template
              v-if="
                outcomes.get(test.id) &&
                outcomes.get(test.id)!.status !== 'passed'
              "
            >
              <div
                v-for="item in [outcomes.get(test.id)!]"
                :key="item.id"
                class="challenge-difference"
              >
                <template v-if="item.status !== 'passed'">
                  <p>
                    {{ item.step ? `步骤 ${item.step} · ` : ''
                    }}{{ item.detail }}
                  </p>
                  <dl
                    v-if="
                      item.expected !== undefined || item.received !== undefined
                    "
                  >
                    <dt>Expected</dt>
                    <dd>
                      <code>{{ item.expected ?? '正常执行' }}</code>
                    </dd>
                    <dt>Received</dt>
                    <dd>
                      <code>{{ item.received ?? '无结果' }}</code>
                    </dd>
                  </dl>
                </template>
              </div>
            </template>
          </li>
        </ul>
        <div class="lab-panel-heading">
          <h2><UiIcon name="playground" /> 控制台</h2>
          <span v-if="result?.elapsedMs !== undefined" class="mono muted"
            >{{ result.elapsedMs }} ms</span
          >
        </div>
        <JavaScriptConsole
          :entries="entries"
          :truncated="truncated"
          :status="status"
        />
      </section>
    </div>

    <section class="challenge-guidance" aria-label="练习提示与参考">
      <details
        v-for="(hint, index) in challenge.hints"
        :key="index"
        class="explanation"
      >
        <summary>提示 {{ index + 1 }}</summary>
        <p>{{ hint }}</p>
      </details>
      <details class="explanation">
        <summary>参考实现与验证说明</summary>
        <pre><code>{{ challenge.solution.source }}</code></pre>
        <p>{{ challenge.solution.explanation }}</p>
        <p>{{ challenge.verification }}</p>
      </details>
      <p class="muted">测试在浏览器隔离环境中运行，仅用于学习反馈。</p>
    </section>
  </article>
</template>

<style scoped>
.challenge {
  min-width: 0;
  overflow: hidden;
}
.challenge-intro,
.challenge-guidance {
  padding: clamp(14px, 3vw, 26px);
}
.challenge-intro > * + * {
  margin-top: 10px;
}
.challenge-toolbar,
.challenge-grid,
.challenge-guidance {
  border-top: 1px solid var(--color-border);
}
.challenge-toolbar {
  display: block;
}
.challenge-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
.challenge-grid .editor-area {
  flex: none;
  height: 18rem;
}
.challenge-results {
  min-width: 0;
  background: var(--color-surface);
}
.challenge-results h2 {
  scroll-margin-block-start: 5rem;
}
.challenge-feedback p {
  margin: 0.5rem 0 0;
  overflow-wrap: anywhere;
  color: var(--color-text);
  font-size: 0.875rem;
}
.challenge-cases {
  margin: 0;
  padding: 0;
  list-style: none;
}
.challenge-cases li,
.challenge-stale {
  padding: 10px 12px;
  border-bottom: 1px solid var(--color-line);
  overflow-wrap: anywhere;
}
.challenge-toolbar .actions,
.challenge-case-title {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
}
.challenge-case-title {
  justify-content: space-between;
  font-size: 13px;
}
.challenge-case-title [data-status='passed'] {
  color: var(--color-teal);
}
.challenge-case-title [data-status='failed'],
.challenge-case-title [data-status='error'],
.challenge-case-title [data-status='timed-out'] {
  color: #ffb0aa;
}
.challenge-difference,
.challenge-stale {
  color: var(--color-text-muted);
  font-size: 13px;
}
.challenge-difference p,
.challenge-difference dl {
  margin: 8px 0 0;
}
.challenge-difference dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 12px;
}
.challenge-difference dd {
  margin: 0;
  white-space: pre-wrap;
}
.challenge-guidance {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.challenge-guidance pre {
  max-width: 100%;
  overflow: auto;
  padding: 12px;
  background: var(--color-code);
}
@media (min-width: 1051px) {
  .challenge-jump {
    display: none;
  }
  .challenge-grid {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  }
  .challenge-grid .lab-editor {
    border-bottom: 0;
    border-right: 1px solid var(--color-border);
  }
  .challenge-grid .editor-area {
    flex: 1;
    min-height: 18rem;
  }
}
</style>
