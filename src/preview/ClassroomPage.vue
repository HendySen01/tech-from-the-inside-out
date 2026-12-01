<script setup lang="ts">
import { computed, ref } from 'vue'
import LessonComplete from '../components/LessonComplete.vue'
import MemoryDiagram from '../components/MemoryDiagram.vue'
import UiIcon from '../components/UiIcon.vue'
import { lessons, type LessonId } from './lessons'
import { presets, type PresetId } from './simulation'

defineProps<{ completed: LessonId[]; storageWarning: boolean }>()
defineEmits<{ toggleComplete: [id: LessonId] }>()

const mode = ref<PresetId>('alias')
const changed = ref(false)
const frame = computed(() => presets[mode.value].frames[changed.value ? 2 : 1])
const answer = ref('')
const options = [
  { id: 'different', value: '1 2' },
  { id: 'same', value: '2 2' },
  { id: 'unchanged', value: '1 1' },
]

function selectMode(id: PresetId) {
  if (mode.value === id) return
  mode.value = id
  changed.value = false
}
</script>

<template>
  <header class="page-intro classroom-intro">
    <p class="eyebrow">
      <span class="js-mark compact">JS</span> JAVASCRIPT · 值与对象
    </p>
    <h1 id="project-title">对象为什么会一起变？</h1>
    <p>从变量绑定到对象身份，观察一次属性修改如何被不同变量共同读到。</p>
  </header>

  <div class="classroom-grid">
    <aside class="classroom-toc panel" aria-labelledby="toc-title">
      <h2 id="toc-title">本课目录</h2>
      <nav aria-labelledby="toc-title">
        <ol>
          <li v-for="(lesson, index) in lessons" :key="lesson.id">
            <a :href="`#${lesson.id}`">
              <span
                class="mono"
                :class="{ complete: completed.includes(lesson.id) }"
              >
                <UiIcon v-if="completed.includes(lesson.id)" name="check" />
                <template v-else>{{
                  String(index + 1).padStart(2, '0')
                }}</template> </span
              >{{ lesson.title
              }}<span v-if="completed.includes(lesson.id)" class="sr-only"
                >，已完成</span
              >
            </a>
          </li>
        </ol>
      </nav>
      <div class="toc-progress" role="status">
        <span>课程进度</span
        ><strong>{{ completed.length }} / {{ lessons.length }}</strong>
      </div>
      <progress
        :value="completed.length"
        :max="lessons.length"
        aria-label="本课进度"
      />
      <p v-if="storageWarning" role="status" class="muted">
        浏览器无法保存进度。当前页面仍可记录完成状态。
      </p>
    </aside>

    <div class="classroom-content">
      <section
        id="values"
        class="lesson-section panel"
        aria-labelledby="values-heading"
        tabindex="-1"
      >
        <div class="lesson-heading">
          <span class="step-label">01</span>
          <h2 id="values-heading">值与绑定</h2>
        </div>
        <p>
          可以用一张表来思考赋值。变量名对应当前绑定的值，赋值先读取右边的值，再更新左边的绑定。
        </p>
        <p>
          执行 <code>let a = 1</code> 和 <code>let b = a</code> 后，两边都是
          <code>1</code>。随后执行 <code>b = 2</code> 只更新
          <code>b</code> 这一项，所以 <code>a</code> 仍是 <code>1</code>。
        </p>
        <LessonComplete
          :done="completed.includes('values')"
          @toggle="$emit('toggleComplete', 'values')"
        />
      </section>

      <section
        id="references"
        class="lesson-section panel"
        aria-labelledby="references-heading"
        tabindex="-1"
      >
        <div class="lesson-heading">
          <span class="step-label">02</span>
          <h2 id="references-heading">对象与引用</h2>
        </div>
        <p>
          对象有自己的身份。<code>const b = a</code>
          让两个绑定指向同一个对象。读取 <code>a.count</code> 和
          <code>b.count</code> 时，都会查到它的同一个属性。
        </p>
        <p>
          <code>const</code>
          禁止给绑定重新赋值，允许修改对象的可写属性。图解里的 A、B
          是教学标记，用来表示对象身份。
        </p>

        <div class="experiment">
          <div class="experiment-heading">
            <div>
              <h3>对象引用实验</h3>
              <p>选一种赋值方式，预测两边的计数，再修改属性。</p>
            </div>
            <span class="simulation-label">受控模拟</span>
          </div>
          <div class="segmented" role="group" aria-label="选择对象赋值方式">
            <button
              type="button"
              :aria-pressed="mode === 'alias'"
              @click="selectMode('alias')"
            >
              共享引用
            </button>
            <button
              type="button"
              :aria-pressed="mode === 'copy'"
              @click="selectMode('copy')"
            >
              展开拷贝
            </button>
          </div>
          <div class="diagram-wrap"><MemoryDiagram :frame="frame" /></div>
          <p class="experiment-note" role="status">{{ frame?.note }}</p>
          <div class="actions">
            <button
              type="button"
              class="button primary"
              :disabled="changed"
              @click="changed = true"
            >
              <UiIcon name="play" />执行 b.count = 2
            </button>
            <button
              type="button"
              class="button"
              :disabled="!changed"
              @click="changed = false"
            >
              <UiIcon name="reset" />重置实验
            </button>
          </div>
        </div>

        <figure class="code-figure">
          <figcaption>
            <UiIcon name="code" />
            {{ mode === 'alias' ? 'shared-reference.js' : 'shallow-copy.js' }}
            <span>JavaScript</span>
          </figcaption>
          <pre
            tabindex="0"
            aria-label="JavaScript 示例代码"
          ><code><span v-for="(line, index) in presets[mode].lines" :key="index" class="code-row"><span aria-hidden="true">{{ index + 1 }}</span>{{ line }}<span v-if="index === presets[mode].lines.length - 1" class="syntax-comment"> // {{ presets[mode].frames.at(-1)?.output }}</span>{{ '\n' }}</span></code></pre>
        </figure>
        <LessonComplete
          :done="completed.includes('references')"
          @toggle="$emit('toggleComplete', 'references')"
        />
      </section>

      <section
        id="copies"
        class="lesson-section panel"
        aria-labelledby="copies-heading"
        tabindex="-1"
      >
        <div class="lesson-heading">
          <span class="step-label">03</span>
          <h2 id="copies-heading">浅拷贝与嵌套对象</h2>
        </div>
        <p>
          <code>{ ...a }</code>
          创建一个新的外层对象，把源对象的自有可枚举属性复制过去。嵌套对象属性的值仍指向原来的嵌套对象。
        </p>
        <figure class="code-figure">
          <figcaption>
            <UiIcon name="code" /> nested-reference.js <span>JavaScript</span>
          </figcaption>
          <pre
            tabindex="0"
            aria-label="嵌套对象浅拷贝示例"
          ><code>const a = { meta: { count: 1 } }
const b = { ...a }
b.meta.count = 2
console.log(a.meta.count) <span class="syntax-comment">// 2</span></code></pre>
        </figure>
        <p>
          例如更新应用的配置时，可同时复制外层配置和本次需要修改的嵌套对象。
        </p>
        <LessonComplete
          :done="completed.includes('copies')"
          @toggle="$emit('toggleComplete', 'copies')"
        />
      </section>

      <section
        id="check"
        class="lesson-section panel"
        aria-labelledby="check-heading"
        tabindex="-1"
      >
        <div class="lesson-heading">
          <span class="step-label">04</span>
          <h2 id="check-heading">检验心智模型</h2>
        </div>
        <pre class="mini-code"><code>const a = { count: 1 }
const b = a
b.count = 2
console.log(a.count, b.count)</code></pre>
        <fieldset class="quiz">
          <legend>最后一行会输出什么？</legend>
          <label v-for="option in options" :key="option.id" class="quiz-option">
            <input
              v-model="answer"
              type="radio"
              name="reference-output"
              :value="option.id"
            />
            <code>{{ option.value }}</code>
          </label>
        </fieldset>
        <p
          class="quiz-feedback"
          :class="{
            correct: answer === 'same',
            incorrect: answer && answer !== 'same',
          }"
          role="status"
        >
          {{
            answer === 'same'
              ? '答对了。两次读取都来自同一个对象。'
              : answer
                ? '再试一次。先画出 a 和 b 分别指向的对象。'
                : '选择答案后会立即显示反馈。'
          }}
        </p>
        <details class="explanation">
          <summary>查看解析</summary>
          <p>
            <code>b = a</code> 读出
            <code>a</code> 中的对象值。两个变量指向同一个对象，所以写入
            <code>b.count</code> 后两次读取均得到 <code>2</code>。
          </p>
        </details>
        <div class="actions">
          <button
            type="button"
            class="button"
            :disabled="!answer"
            @click="answer = ''"
          >
            <UiIcon name="reset" />重做题目
          </button>
          <LessonComplete
            :done="completed.includes('check')"
            @toggle="$emit('toggleComplete', 'check')"
          />
        </div>
      </section>
      <a class="button" href="/preview/playground"
        >去实验室继续验证<UiIcon name="arrow"
      /></a>
    </div>
  </div>
</template>
