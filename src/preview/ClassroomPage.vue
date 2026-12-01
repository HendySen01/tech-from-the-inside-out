<script setup lang="ts">
import { computed, ref } from 'vue'
import { learningTextLimit } from '../../shared/learning'
import LessonComplete from '../components/LessonComplete.vue'
import LessonExperiment from '../components/LessonExperiment.vue'
import LessonQuiz from '../components/LessonQuiz.vue'
import UiIcon from '../components/UiIcon.vue'
import { useLearningScope } from './learning-scope'
import { lessons, type LessonId } from './lessons'
import { presetSource } from '../../shared/simulation'

defineProps<{ completed: LessonId[]; storageWarning: boolean }>()
defineEmits<{ toggleComplete: [id: LessonId] }>()

const { pageUrl, storageKey, sync } = useLearningScope()
const practiceKey = storageKey('answers.v1.copy-practice')
const guestPractice = ref('')
const practice = computed(() => {
  if (!sync) return guestPractice.value
  const saved = sync.current('practice:copy-practice')
  return saved?.kind === 'practice' ? saved.text : ''
})
const practiceStatus = ref('')
if (!sync) {
  try {
    guestPractice.value = localStorage.getItem(practiceKey) ?? ''
    if (guestPractice.value) practiceStatus.value = '已恢复本机草稿。'
  } catch {
    practiceStatus.value = '此浏览器无法恢复草稿。'
  }
}

function updatePractice(event: Event) {
  const text = (event.target as HTMLTextAreaElement).value
  if (sync) {
    sync.set({ kind: 'practice', text })
    if (sync.ready.value)
      sync.set({
        kind: 'position',
        target: { page: 'classroom', lesson: 'check' },
      })
    return
  }
  guestPractice.value = text
  try {
    if (practice.value) localStorage.setItem(practiceKey, practice.value)
    else localStorage.removeItem(practiceKey)
    practiceStatus.value = practice.value
      ? '草稿已保存到此浏览器。'
      : '草稿已清空。'
  } catch {
    practiceStatus.value = '此浏览器无法保存草稿，当前输入仍保留。'
  }
}
</script>

<template>
  <header class="page-intro classroom-intro">
    <p class="eyebrow">
      <span class="js-mark compact">JS</span> JAVASCRIPT · 值与对象
    </p>
    <h1 id="project-title">对象为什么会一起变？</h1>
    <p>从一次意外修改出发，预测属性读取结果，再用逐行实验检验。</p>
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
                }}</template>
              </span>
              {{ lesson.title }}
              <span v-if="completed.includes(lesson.id)" class="sr-only"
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

    <article class="classroom-content" aria-label="值与对象课堂正文">
      <section
        id="values"
        class="lesson-section"
        aria-labelledby="values-heading"
        tabindex="-1"
      >
        <h2 id="values-heading">值与绑定</h2>
        <p>
          假设设置页先从当前配置创建一份编辑草稿。你只修改草稿中的计数，预览却马上变了。要判断哪里共享了数据，先问每个变量当前存着什么值。
        </p>
        <h3>把名字、值和对象身份分开</h3>
        <p>
          可以把变量绑定想象成一张表。执行 <code>let b = a</code> 时，JavaScript
          读取 <code>a</code> 的当前值，再用它初始化
          <code>b</code>。如果值是数字 <code>1</code>，两处各得到
          <code>1</code>。之后执行 <code>b = 2</code>，只有
          <code>b</code> 的绑定改变。
        </p>
        <p>
          对象值带有身份。同样的属性内容可以出现在两个不同对象里。图中的 A、B、C
          和 D
          是用来追踪身份的标签，箭头表示引用关系，帮助你预测读写涉及哪个对象。
        </p>
        <LessonExperiment
          id="primitive-values"
          title="原始值实验"
          :modes="['primitive']"
          prompt="预测给 b 重新赋值后，a 会读到几。"
        />
        <LessonComplete
          :done="completed.includes('values')"
          @toggle="$emit('toggleComplete', 'values')"
        />
      </section>

      <section
        id="references"
        class="lesson-section"
        aria-labelledby="references-heading"
        tabindex="-1"
      >
        <h2 id="references-heading">对象与引用</h2>
        <p>
          编辑草稿时，如果只执行 <code>const b = a</code>，<code>b</code>
          得到的是原来那个对象。读图时先找变量名，再沿箭头找对象身份，最后读对象卡片上的属性。
        </p>
        <h3>跟着一次属性写入</h3>
        <ol class="mechanism">
          <li>
            <code>const a = { count: 1 }</code> 创建对象 A，并把
            <code>a</code> 绑定到 A。
          </li>
          <li>
            <code>const b = a</code> 读取 A 这个对象值。现在 <code>a</code> 和
            <code>b</code> 均指向 A。
          </li>
          <li>
            <code>b.count = 2</code> 先找到
            <code>b</code> 指向的对象，再把该对象的 <code>count</code> 写成
            <code>2</code>。<code>const</code> 固定绑定，对象属性仍可改动。
          </li>
          <li>
            读 <code>a.count</code> 和 <code>b.count</code> 时，两次都沿箭头到达
            A。
          </li>
        </ol>
        <LessonExperiment
          id="reference-operations"
          title="同一份设置的三种操作"
          :modes="['alias', 'copy', 'rebind']"
          prompt="每种方式都从 count = 1 开始。先预测输出，再观察哪条箭头或哪个属性发生变化。"
        />
        <p>
          <code>let b = a</code> 后执行 <code>b = { count: 2 }</code> 会让
          <code>b</code> 改指向新对象。执行
          <code>b.count = 2</code> 则会写到当前箭头的终点。对象身份也可以用
          <code>a === b</code> 检查。
        </p>
        <LessonComplete
          :done="completed.includes('references')"
          @toggle="$emit('toggleComplete', 'references')"
        />
      </section>

      <section
        id="copies"
        class="lesson-section"
        aria-labelledby="copies-heading"
        tabindex="-1"
      >
        <h2 id="copies-heading">浅拷贝与嵌套对象</h2>
        <p>
          <code>{ ...a }</code>
          创建新外层对象，并把源对象的自有可枚举属性值复制过去。<code
            >meta</code
          >
          的值本身引用了一个对象，复制这个属性后，两张外层卡片各有一条指向同一个
          <code>meta</code> 对象的箭头。
        </p>
        <LessonExperiment
          id="nested-copying"
          title="复制外层与复制修改路径"
          :modes="['nested', 'nested-copy']"
          prompt="先预测 a.meta.count。沿 b → 外层对象 → meta → 嵌套对象读图，再比较两种输出。"
        />
        <h3>设置草稿怎样避免提前修改原数据？</h3>
        <p>
          编辑器需要在用户点击保存前保留原配置。只复制外层时，写入草稿的
          <code>meta.count</code> 会同时影响原预览。复制外层和本次要修改的
          <code>meta</code> 后，可以独立编辑计数，其他字段仍沿用原来的值。
        </p>
        <LessonComplete
          :done="completed.includes('copies')"
          @toggle="$emit('toggleComplete', 'copies')"
        />
      </section>

      <section
        id="check"
        class="lesson-section"
        aria-labelledby="check-heading"
        tabindex="-1"
      >
        <h2 id="check-heading">检验心智模型</h2>
        <h3>理解题</h3>
        <LessonQuiz
          id="reference-understanding"
          question="共享引用时，b.count = 2 改动了什么？"
          feedback="答对了。两个绑定继续指向对象 A。"
          hint="沿着 b 的箭头找到写入发生的位置。"
          explanation="b.count 是对象属性的位置。赋值更新对象 A 的属性，a 和 b 的绑定仍指向 A。"
        />
        <h3>输出预测</h3>
        <LessonQuiz
          id="nested-output"
          question="这段代码最后输出什么？"
          :code="presetSource('nested')"
          feedback="答对了。两次读取到达同一个嵌套对象。"
          hint="先画出 A.meta 和 B.meta 的箭头，再追踪 count 写到哪里。"
          explanation="展开只复制外层。两边的 meta 都指向对象 C，因此把 C.count 改成 2 后，两次读取都得到 2。"
        />
        <h3>独立实践</h3>
        <div class="lesson-practice">
          <p id="practice-prompt">
            为以下配置创建草稿，把草稿的 <code>meta.count</code> 更新为
            <code>3</code>，同时保留原计数 <code>1</code>。写出代码，并说明
            <code>draft === config</code> 和
            <code>draft.meta === config.meta</code> 的结果。
          </p>
          <pre
            class="mini-code"
            tabindex="0"
          ><code>const config = { name: 'Lab', meta: { count: 1 } }</code></pre>
          <label for="practice-answer">代码与解释</label>
          <textarea
            id="practice-answer"
            :value="practice"
            :maxlength="sync ? learningTextLimit : undefined"
            rows="5"
            spellcheck="false"
            aria-describedby="practice-prompt"
            @input="updatePractice"
          />
          <p v-if="!sync" class="muted" role="status">
            {{ practiceStatus || '输入会保存在此浏览器。' }}
          </p>
          <details class="explanation">
            <summary>查看参考答案</summary>
            <pre
              class="mini-code"
              tabindex="0"
            ><code>const draft = { ...config, meta: { ...config.meta } }
draft.meta.count = 3</code></pre>
            <p>
              两次身份比较都得到 <code>false</code>，因为外层和
              <code>meta</code> 都新建了对象。原计数仍为
              <code>1</code>，草稿计数为 <code>3</code>。
            </p>
          </details>
        </div>
        <h3>回顾与下一步</h3>
        <ul class="mechanism">
          <li>
            遇到 <code>b = …</code> 时检查绑定变化，遇到
            <code>b.count = …</code> 时沿引用找到被写入的对象。
          </li>
          <li>
            若嵌套题答错，返回<a class="text-link" href="#copies"
              >浅拷贝与嵌套对象</a
            >，比较两条 <code>meta</code> 箭头。
          </li>
        </ul>
        <div class="actions">
          <LessonComplete
            :done="completed.includes('check')"
            @toggle="$emit('toggleComplete', 'check')"
          />
          <a class="button" :href="pageUrl('playground?preset=nested-copy')"
            >在实验室复现<UiIcon name="arrow"
          /></a>
          <a class="text-link" :href="pageUrl('paths')">返回学习路线</a>
        </div>
      </section>
    </article>
  </div>
</template>
