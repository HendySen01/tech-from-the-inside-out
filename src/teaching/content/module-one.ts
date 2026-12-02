import { formalLessons } from '../../../shared/javascript'
import { experiments, quizzes, type QuizId } from '../../../shared/learning'
import { presetSource } from '../../../shared/simulation'
import type { BlockOf, TeachingLesson } from '../../../shared/teaching/schema'

type FormalId = (typeof formalLessons)[number]['id']
type GuidedLessonId = Exclude<FormalId, 'value-types'>
type LessonContent = Pick<TeachingLesson, 'objectives' | 'blocks' | 'actions'>
type ModuleLesson = {
  focus: string
  lead: string
  objectives: string[]
  model: string[]
  engine: string
  experiment: Exclude<keyof typeof experiments, 'lab'>
  watch: string
  why: string
  explain: string
  practice: string
  task: string
  starter?: string
  answer: string
  example: string
  review: string[]
  prediction: Extract<QuizId, `${string}-predict`>
  transfer: Extract<QuizId, `${string}-transfer`>
}

const moduleOne = {
  values: {
    focus: '一次赋值到底改了哪里？',
    lead: '设置页先读取默认数量，再让编辑框持有同一个初始数字。用户改编辑框时，默认设置是否会一起动？用两个名字画出赋值前后的绑定表。',
    objectives: [
      '分开右侧求值、声明初始化和后续赋值。',
      '用 let、const 和属性写入解释哪些位置会变化。',
    ],
    model: [
      '声明可以创建一个名字及其绑定。let draft = saved 先求右侧 saved 的当前值，再初始化 draft。draft = saved + 1 先读取 saved 并完成加法，再更新已存在的 draft 绑定。只看表达式写在哪一行不足以解释读写顺序。',
      'let 允许赋值更新绑定，const 声明初始化后停止重新绑定。对普通对象，const config = { count: 1 } 之后通常仍可写 config.count。要求的是保持同一个 config 绑定，对象属性的可写性由对象自身决定。',
      '检查 a、b 的当前值时要标出时间。写 let a = 1; let b = a; a = 9; 时，最后得到 a 为 9、b 为 1。即使两行曾经读到相同数字，后续绑定更新也各自发生。',
    ],
    engine:
      'src/preview/PlaygroundPage.vue 通过 selected.value 选择当前预设。切换预设会更新 selected 的 value 属性。可变的是这个状态属性，selected 本身通过 const 保存同一个 Vue ref。',
    experiment: 'primitive-values',
    watch:
      '看完第 2 行后先停住，在图上写下 a、b 的值，再执行第 3 行。最后把写入 b 的动作与读取 a 的动作分开描述。',
    why: '为什么写 b 之后 a 还是 1？',
    explain:
      '第 2 行读取 a 的当前数字，第 3 行的赋值目标是 b。源码没有写入 a 的路径。若要两个数据始终同步，应根据同一个来源计算，而非期待初始化建立持续连接。',
    practice: 'binding-practice',
    task: '写出示例每一步的 base 和 draft。随后改写，让用户取消时恢复初始数量，同时保留取消前最后一次编辑值。为初始化、编辑、取消各写一条预期结果。',
    starter: 'const base = 4\nlet draft = base\ndraft = draft + 2',
    answer:
      '初始化 draft 为 4，编辑后为 6，取消读取 base 后回到 4。需要记住最后一次编辑值时，在取消前把 6 保存到新的绑定。base 全程是 4。',
    example:
      'const base = 4\nlet draft = base\ndraft = draft + 2\nconst lastEdit = draft\ndraft = base\nconsole.log(base, lastEdit, draft)',
    review: [
      '标明赋值的右侧读取与左侧写入，先求值后写入。',
      '判断 const 约束的是哪一处绑定，再检查操作是否其实在写属性。',
    ],
    prediction: 'binding-predict',
    transfer: 'binding-transfer',
  },
  'primitive-object': {
    focus: '保存一段文本和保存一个对象',
    lead: '表单要记录改名之前的标题，也要记录编辑前的设置。把原字符串和原设置分别赋给两个新名字，哪一份会在编辑后看到变化？',
    objectives: [
      '用不可变原始值与对象身份解释读写差异。',
      '判断已有字符串值、新字符串与可写属性各自如何变化。',
    ],
    model: [
      '原始值不可变。改变 a 绑定的新字符串并不会改旧字符串。字符串方法能产生别的字符串值。先记录 text，再调用 text.toUpperCase()，只有显式使用方法结果才会在别处得到大写。',
      '对象的值包含可观察的身份。多个变量可以持有同一个对象。当其中一条路径写入可写属性，其他指向该对象的路径能观察到新属性值。给变量重新赋值和改对象属性是两个不同动作。',
      '把字符串存进对象属性时，属性得到当时的值。让外部 label 后来指向另一字符串不会重写对象属性。另一方面，给对象的 label 属性写新字符串，旧字符串值也没有被改写。',
    ],
    engine:
      'src/learning/sync.ts 用记录键区分各活动。草稿文字可直接保存为字符串值。更新字典时创建新外层字典，避免仅保留两个名字却共同指向一份可变记录。',
    experiment: 'value-vs-property',
    watch:
      '比较第 5 行的变量赋值与第 6 行的属性赋值。说出旧文本、当前文本和对象中的文本各来自哪里。',
    why: '哪一行在写对象？',
    explain:
      '第 5 行只把 label 绑定到 saved。第 6 行选择 shared 所持有的对象 A，并写入 A.label。oldLabel 保存原来的字符串 draft，settings 仍访问 A，所以最终读到 archived。',
    practice: 'primitive-practice',
    task: "给示例添加 title = title.trim() 和 alias.title = 'published'。预测 before、title、editor.title 各是什么。再补一行让空格修剪后的标题写回 editor，解释为什么需要显式写入。",
    starter:
      "let title = ' draft '\nconst before = title\nconst editor = { title }\nconst alias = editor",
    answer:
      'before 保存含空格的原始字符串，title 是 draft，editor.title 先变为 published。显式执行 editor.title = title 后，属性才会成为修剪后的 draft。',
    example:
      "title = title.trim()\nalias.title = 'published'\nconsole.log(JSON.stringify(before), title, editor.title)\neditor.title = title",
    review: [
      '原始值可直接保留作当时的独立值。对象绑定保存的身份可能通过其他路径被观察。',
      '看到新字符串值时，确认表达式结果最后写到了哪个位置。',
    ],
    prediction: 'primitive-predict',
    transfer: 'primitive-transfer',
  },
  conversion: {
    focus: '为什么购买数量变成 021？',
    lead: '文本输入框返回 "02"。用户点加一，界面显示 021。分析时先列出两边的值及类型，然后确定这个运算符要拼接、相加还是比较。',
    objectives: [
      '预测转换与常见比较规则。',
      '区分空白、零和非法数量，为字段定义显式输入边界。',
    ],
    model: [
      "HTML 输入框的 value 是字符串。Number('02') 得到 2，Number('') 与 Number('  ') 得到 0，Number('NaN') 得到 NaN。Boolean('false') 为 true，因为非空字符串在布尔转换中为真。",
      "当这里的 + 有字符串操作数时，会走拼接，'02' + 1 得到 '021'。使用 Number 后两个操作数都是数字时才进行这里需要的数值加法。转换不会就地改变原输入绑定。",
      '=== 遇到不同类型立即判为不等。== 有特定的逐步转换规则，字符串与数字比较可转换字符串。Object.is 区分 +0 和 -0，也把 NaN 与自身视为相同。这两点与 === 不同。检查 NaN 可用 Number.isNaN。',
      "显式转换还需要业务校验。例如纯十进制非负整数数量先校验字符串，再转换，最后检查 Number.isSafeInteger 与上下界。这个策略也能拒绝 'Infinity'、指数格式和超大值，除非接口明确接受它们。",
    ],
    engine:
      'server/learning/http.ts 从 URLSearchParams 读取版本并调用 Number，随后由 courseQuery 检查正整数和允许范围。转换后的结果仍需要对照接口契约。',
    experiment: 'input-conversion',
    watch:
      '逐步记录 raw、joined、count 的类型。在最后一步之前写下 === 与 == 各自的判断理由。',
    why: '为什么这里的两个相等结果不同？',
    explain:
      "字符串 '02' 保留自己的类型，数字 2 是显式转换得到的新值。=== 见到两类值便返回 false。== 在这组输入里转换字符串，所以得到 true。即使两者有时结论相同，也应明确比较的值来自哪个转换边界。",
    practice: 'conversion-practice',
    task: "写 parseQuantity(raw)，允许纯十进制字符串和前导零，拒绝空白、负数、小数、指数及超过 99 的数字。用 '0'、'02'、' '、'1e1'、'100' 写输入和预期结果。说明 Number(raw) 单独使用会漏掉哪两类情况。",
    answer:
      "先用正则限制纯十进制，再转换并校验范围。'0' 与 '02' 得到 0 和 2。空白、指数和 100 拒绝。Number 单独处理时可能把空白当 0、指数当 10，范围也要显式验证。",
    example: `function parseQuantity(raw) {
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) return null
  const count = Number(raw)
  return Number.isSafeInteger(count) && count <= 99 ? count : null
}`,
    review: [
      '先写类型和运算符，再预测会触发的转换。',
      '让校验反映业务格式、范围与边界，特别覆盖空白和零。',
    ],
    prediction: 'conversion-predict',
    transfer: 'conversion-transfer',
  },
  references: {
    focus: '为什么设置预览跟着草稿变化？',
    lead: '编辑偏好设置后，用户还没保存，主界面预览先变了。请记录哪些变量共享同一个配置对象，找出哪次写入跨过了草稿边界。',
    objectives: [
      '用身份图解释共享属性写入、重新绑定与分离对象。',
      '用 === 和属性读值证明状态是否隔离。',
    ],
    model: [
      '执行 const b = a 会读取 a 的对象值。两条箭头到同一对象 A。执行 b.count = 2 时，找到 A 并改普通可写属性，所以从 a 和 b 再读都得到 2。',
      '不同对象可以拥有相同的属性和值。两个独立对象字面量创建各自的新身份，=== 比较身份。若对持有 A 的 let b 执行 b = { count: 2 }，只会把 b 重新绑定到 B，a 仍持有 A。',
      '对象 A/B 是标签。箭头描述通过绑定或属性能访问哪个对象，不代表任何物理内存地址。复制外层对象在示例中能隔离 count，因为 count 本身是原始值。',
    ],
    engine:
      'src/learning/sync.ts 在更新记录时先展开 records.value 创建新字典，再替换当前条目。旧字典与新字典即使共享别的条目，也有各自的外层身份。',
    experiment: 'reference-operations',
    watch:
      '三种模式从同一个初值开始。对每种模式先预测两项输出，再把差异分别归到修改属性、新建对象或重新绑定。',
    why: '怎样分辨属性修改与重新绑定？',
    explain:
      '左侧 b.count 沿 b 找对象并写属性。左侧 b 是名字，写入改变的是它持有的值。新建对象的模式如果改变了外层身份，原对象的 count 就不会因该次独立写入而变化。',
    practice: 'identity-practice',
    task: '从 original 和 editor 共享开始，先写一条修改 editor.count 的语句，再写一条只让 editor 指向新对象的语句。逐步预测 original.count、editor.count、original === editor。把原本期望仅更新草稿的第一步改成安全写法。',
    starter: 'const original = { count: 1 }\nlet editor = original',
    answer:
      '在共享阶段写属性，两方都读到新值且身份相同。editor 改绑后不再共享。要从第一次编辑就隔离，可在写入前创建独立外层对象，本例只修改原始值字段。',
    example:
      'editor = { ...original, count: 2 }\nconsole.log(original.count, editor.count, original === editor)',
    review: [
      '给每个新对象标一个新身份。先判左侧是名字还是属性。',
      '形状相同只描述内容，=== 对对象询问是否同一身份。',
    ],
    prediction: 'identity-predict',
    transfer: 'identity-transfer',
  },
  copies: {
    focus: '一层展开到底复制了什么？',
    lead: '草稿对象和原设置做全等比较得到 false，团队却发现原设置的 meta.count 被改了。请把每一层对象分别画出来，指出间接共享藏在哪一条箭头上。',
    objectives: [
      '确定对象展开的属性边界和嵌套共享关系。',
      '用两个深度的身份断言验证复制修改路径。',
    ],
    model: [
      '{ ...a } 创建新的外层对象。它读取源对象的自有、可枚举属性键和值，包含符合条件的 symbol 键。读取 getter 可以调用 getter，复制的是读取所得的值。原型、访问器描述符和不可枚举属性不会照搬到新对象。',
      '复制 meta 这个属性时，如果读取到对象 C，它会在新外层属性上仍指向 C。要隔离 meta.count，须新建另一份 meta。若之后还要改 meta 内的对象，路径更深处也要新建对应对象。',
      '复制路径保留未修改的旁支。例如改 meta.count 不必复制只读的 theme，但共享 theme 是明确的约定。以后在任一侧写入共享 theme 两侧都可能观察到。',
    ],
    engine:
      'src/learning/sync.ts 对 records.value 用对象展开创建 next，再通过键替换或删除一条记录。它利用浅拷贝保留其他记录的身份，并避免写入旧字典的键。',
    experiment: 'nested-copying',
    watch:
      '在任何写入前分别记录两个外层与两个 meta 的身份。切换到复制修改路径模式，用第二次结果证实你的图。',
    why: '外层不同，为什么两边还会同时变化？',
    explain:
      '身份检查应沿写入路径逐层进行。外层的不同只说明 a 与 b 的对象身份不同，meta 仍可指向 C。复制 meta 后，沿 b.meta 到达 D，才隔离了 count 的写入。',
    practice: 'spread-practice',
    task: '给示例创建新布局，只调整 font.size。写出三条身份断言，分别检查根、font、colors。再指出该方案的共享边界，解释如果要改 colors.bg 需要另外复制什么。',
    starter: "const layout = { font: { size: 14 }, colors: { bg: 'dark' } }",
    answer:
      '新根与新 font 均不同，colors 暂时同一。要改背景色时再复制 colors，保持旧对象可独立读取。只检查根的身份不足以证明 font 的隔离。',
    example:
      'const draft = { ...layout, font: { ...layout.font, size: 16 } }\nconsole.assert(draft !== layout)\nconsole.assert(draft.font !== layout.font)\nconsole.assert(draft.colors === layout.colors)',
    review: [
      '对象展开复制一层自有可枚举属性值，嵌套值可以保留原身份。',
      '验收浅拷贝时应写身份断言和旧属性值断言。',
    ],
    prediction: 'spread-predict',
    transfer: 'spread-transfer',
  },
  'deep-copy': {
    focus: '要一份独立快照，还是要一个新状态？',
    lead: '设置编辑器既要保存可以撤销的快照，又要在每次修改时保留无关分支的身份以便比较。先写出两个操作各自需要隔离到哪一层。',
    objectives: [
      '区分宿主结构化克隆、浅拷贝和不可变更新。',
      '根据共享边界选择策略并写身份、旧值断言。',
    ],
    model: [
      '浏览器的 structuredClone 是宿主 API，由 HTML 标准描述。对支持的数据可重建对象图，保留循环和图内重复引用的关系。Date 和 Map 可克隆，函数不可克隆，会触发 DataCloneError。普通自定义类的原型和属性描述符也不应假定会保留。',
      'JSON 往返适合已接受 JSON 约束的数据格式。它会遗漏一些值，Date 通常序列化为字符串，循环结构会抛错。它无法承诺保留 JavaScript 对象图的身份关系和类型。',
      '不可变更新保护先前状态；做法是新建从根到改动所在的对象，未受影响的分支可共享。结构共享不是冻结对象。若其他代码仍会修改共享分支，就必须改变写入契约或选择独立快照。',
      '工程判断依次检查输入类型限制、哪些分支允许共享、如何验证隔离，再衡量复制规模。使用克隆前先问对象中是否有函数、DOM 或其他不支持的资源。',
    ],
    engine:
      'src/learning/sync.ts 把待同步操作和记录集合分开，通过对象展开修改目标条目。这个模式要求其他逻辑也按修订替换条目，旧快照才能保持语义稳定。',
    experiment: 'snapshot-path',
    watch:
      '先做三列预测：旧值写入后快照的 count、新视图的 count、两边的 theme 是否共享。对照第 2、3 行的身份和第 4 行的探针。',
    why: '为什么两个 count 独立，theme 却仍然共享？',
    explain:
      '快照的克隆创建一份新的普通数据图。新视图只复制根和 meta，保留原 theme。两种方案都隔离 meta，但只有快照也隔离 theme。选择取决于后续写入是否允许作用在共享分支。',
    practice: 'deep-practice',
    task: '为编辑器写 saveUndo 和 updateRate。撤销快照需要隔离 prefs 和 billing，费率更新只改 billing.rate，保留 prefs 身份。用身份和数值断言验证，并解释传入函数或 DOM 节点时为什么需要先定义快照数据边界。',
    starter: 'const state = { prefs: { dark: true }, billing: { rate: 2 } }',
    answer:
      '先限定快照为兼容的数据形状。structuredClone 为 prefs 和 billing 建立独立对象。更新只替换根和 billing，旧 rate 保持 2，prefs 共享。函数或 DOM 节点不应直接放进该克隆数据，应用可提取纯数据。',
    example:
      'const saveUndo = (state) => structuredClone(state)\nconst updateRate = (state, rate) => ({\n  ...state,\n  billing: { ...state.billing, rate },\n})\nconst undo = saveUndo(state)\nconst next = updateRate(state, 3)\nconsole.assert(undo.prefs !== state.prefs && undo.billing !== state.billing)\nconsole.assert(next.prefs === state.prefs && state.billing.rate === 2)',
    review: [
      '看清楚克隆支持的输入形状和所需身份边界。',
      '点更新时复制修改路径，约束对共享分支的后续写入。',
    ],
    prediction: 'deep-predict',
    transfer: 'deep-transfer',
  },
  check: {
    focus: '让购物车草稿真正独立',
    lead: '测试报告显示用户没按保存，已提交商品数量却发生变化。空白输入也被当作 0。准备分别给出转换规则、对象写入位置和可验证的修复。',
    objectives: [
      '串联输入校验、赋值和对象身份。',
      '独立修复购物车草稿并验证边界和旧状态。',
    ],
    model: [
      '定位问题需要两张表。输入表记录 raw 类型、转换结果及是否合法。身份表记录 saved、draft 与它们的 item 关系。先分别推理这两张表，最后再联系同一次编辑。',
      '点击保存之前应维持一个稳定的旧记录。让草稿更新返回新根和新 item。对未变分支如果选择结构共享，应约束后续变更同样采用复制路径。',
      '验收用独立的断言。内容断言检查 saved.item.quantity 与草稿数量。身份断言检查两条 item 路径是否分离。边界断言覆盖空字符串、零、上界和无效字符。',
    ],
    engine:
      'server/learning/http.ts 的路由验证输入后才把操作交给存取层。src/learning/sync.ts 用记录键和独立修订更新数据。购物车练习用同样的顺序分开验证入口和状态写入。',
    experiment: 'cart-draft',
    watch:
      '先预测输出，再逐步确认 raw 输入的类型、Number 的结果及写入发生的对象。最后指出哪一行能够阻止原状态被污染。',
    why: '只修 Number 或只复制根，够吗？',
    explain:
      "实验里 Number('02') 正确产生 2，但它被写进共享 item。空白校验与对象分离是独立约束。先验证输入格式，再复制根和商品对象，把数量写到新商品上。",
    practice: 'cart-practice',
    task: "交付 editQuantity(saved, raw)。接受 '0' 到 '99' 的纯十进制字符串并允许前导零，失败返回 null。保持 saved 和原 item 的属性。用 '02'、'0'、' '、'100'、'2x' 写测试，并判断 draft.item !== saved.item。扩展题：如果 shipping 也允许编辑，补充它的更新边界。",
    starter:
      "const saved = { item: { quantity: 1 }, shipping: { region: 'HK' } }",
    answer:
      '先验证格式和范围。合法输入创建新根和新 item，保留旧数量。未修改的 shipping 可以共享。若也要改 region，再复制对应路径。测试同时覆盖返回值和原记录。',
    example: `function editQuantity(saved, raw) {
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) return null
  const quantity = Number(raw)
  if (!Number.isSafeInteger(quantity) || quantity > 99) return null
  return { ...saved, item: { ...saved.item, quantity } }
}
const draft = editQuantity(saved, '02')
console.assert(draft.item.quantity === 2 && saved.item.quantity === 1)
console.assert(draft.item !== saved.item && draft.shipping === saved.shipping)
console.assert(editQuantity(saved, '0').item.quantity === 0)
for (const input of [' ', '100', '2x', 2]) {
  console.assert(editQuantity(saved, input) === null)
}`,
    review: [
      '输入先按契约转换和校验，再写新状态。',
      '逐层检查身份和旧值。能用反例解释失败位置，就可以迁移到新场景。',
    ],
    prediction: 'cart-predict',
    transfer: 'cart-transfer',
  },
} satisfies Record<GuidedLessonId, ModuleLesson>

const questions = {
  'types-understand': {
    question:
      'typeof null 与 typeof [] 都得到 "object"。这两个值的语言类型是什么？',
    hint: '回到分类图，对比语言类型和 typeof 两列。',
    analysis:
      'null 属于 Null，[] 属于 Object。同一个 typeof 标签可以覆盖多种情形。',
  },
  'types-compare': {
    question: '想接收 2，同时拒绝 "2"、NaN 和 Infinity。哪项检查符合要求？',
    hint: '同时想一想 Infinity 是否通过 NaN 检查，以及数字字符串是否会被接受。',
    analysis:
      'Number.isFinite 只接受有限的 Number 值。typeof 会让 NaN 和 Infinity 通过。!Number.isNaN 还会让 "2" 与 Infinity 通过。',
  },
  'types-predict': {
    question: '输入的 typeof 和数组判断依次是什么？',
    hint: '先看引号、null 和数组分别由哪个操作判断。',
    analysis:
      'raw 带引号，因此是字符串。typeof null 的历史结果是 object。Array.isArray 对数组返回 true。',
  },
  'types-transfer': {
    question: '接口要求 tags 必须是数组。哪项可以作为数组检查？',
    hint: '想想 null 与普通对象也可能得到 object 标签。',
    analysis: 'Array.isArray 检查实际是否为数组。typeof 不提供 array 标签。',
  },
  'binding-predict': {
    question: '执行完 b = 2 后，两个读取分别得到什么？',
    hint: '分别记录读取 a 和写入 b 两个动作。',
    analysis: '初始化 b 时读取的是数字 1。第三行只更新 b 的绑定，a 仍是 1。',
  },
  'binding-transfer': {
    question:
      '想让 draft 在初始化后可重新绑定到另一份草稿。对 const 的描述哪项正确？',
    hint: '区分声明时初始化、后续赋值与属性写入。',
    analysis:
      'const 声明时初始化，之后不能重绑。要替换绑定可选择 let，对象是否能改属性取决于对象和属性本身。',
  },
  'primitive-predict': {
    question: 'oldLabel、label 与 settings.label 的值各是什么？',
    hint: '逐个区分字符串赋值和对对象 A 的属性写入。',
    analysis:
      'oldLabel 保存初值。label 的重绑独立发生。settings 和 shared 都能读取写入 A 的 archived。',
  },
  'primitive-transfer': {
    question: "执行 const text = 'go'; text.toUpperCase() 时会怎样？",
    hint: '想想表达式的返回值是否写入了绑定。',
    analysis: 'toUpperCase 返回 GO。未保存返回结果时，text 仍然保存字符串 go。',
  },
  'conversion-predict': {
    question: '按控制台参数顺序预测输出。',
    hint: '先做 Number，再分别判断两种比较有无转换。',
    analysis:
      '加法遇到字符串后拼接。转换出的 2 与数字 2 全等。原字符串和数字只在这次宽松比较中相等。',
  },
  'conversion-transfer': {
    question: '数量允许 0，空白输入必须报错。哪种方案能区分两者？',
    hint: "单独计算 Number('')，再检查它能否通过后续条件。",
    analysis:
      '空白会被 Number 转成 0，因此应先判空，按字段规则校验格式、整数和范围。',
  },
  'identity-predict': {
    question: '在共享对象模式，属性写入后两次读取是什么？',
    hint: '给对象起一个身份标签，数数有几个对象。',
    analysis: '两个读取都到达 A。给 A.count 写入 2 后，两次读取都是 2。',
  },
  'identity-transfer': {
    question:
      'const a = { count: 1 }; const b = { count: 1 }; a === b 的结果是什么？',
    hint: '比较对象身份，试着给两次字面量求值分别贴标签。',
    analysis:
      '每次对象字面量求值创建新对象。全等比较对象身份，因此得到 false。',
  },
  'spread-predict': {
    question:
      '写入前，a === b 和 a.meta === b.meta 分别是什么？写入后这段代码又输出什么？',
    hint: '展开连接了外层新对象，再检查 meta 这个属性的值。',
    analysis:
      '展开产生不同的外层身份。meta 仍指向原嵌套对象，因此第二个比较为 true。写入共享对象后，两边都会读到 2。',
  },
  'spread-transfer': {
    question: '对象展开会读取哪些属性？',
    hint: '区分属性是否属于对象本身、是否可枚举。',
    analysis:
      '展开读取自身可枚举属性值，包括符合条件的 symbol 键。它不复制描述符或原型。',
  },
  'deep-predict': {
    question: '向原对象的 meta.count 写入后，三个输出是什么？',
    hint: '分别检查快照的 meta、新状态的 meta 和未改的 theme。',
    analysis:
      '快照保存开始时的 1，新状态的 meta 保存 2。theme 保持结构共享，身份比较为 true。',
  },
  'deep-transfer': {
    question: '更新新状态的一处字段并让未改主题保留身份。应该选择什么？',
    hint: '分别列出必须替换的祖先和不变的旁支。',
    analysis: '复制从根到所改字段的对象路径。旧分支不被写入，旁支仍可共享。',
  },
  'cart-predict': {
    question: '草稿修改后，已提交数量与草稿数量各是多少？',
    hint: '分别跟踪 Number(input) 和写入目标的对象身份。',
    analysis:
      'Number 将字符串转换成数字 2。草稿只复制了外层，写入的商品对象被两边共同读取。',
  },
  'cart-transfer': {
    question: '哪种保存方案同时保护旧状态和数量类型？',
    hint: '分开验证输入边界和共享对象边界。',
    analysis:
      '先校验数量，再用新商品对象构造新草稿。已提交状态在确认保存前不受草稿影响。',
  },
} as const

const code = (value: string) => ({ kind: 'code', text: value }) as const
const text = (...parts: (string | ReturnType<typeof code>)[]) =>
  parts.map((part) =>
    typeof part === 'string' ? { kind: 'text' as const, text: part } : part,
  )
const sample = (source: string) => ({ language: 'javascript', source })

function response(questionId: keyof typeof questions) {
  const { question, hint, analysis } = questions[questionId]
  const { title, options } = quizzes[questionId]
  return {
    id: questionId,
    questionId,
    title,
    question,
    options: [...options],
    hint,
    correctFeedback: '正确。用源码中的读写位置说明你的理由，再展开解析核对。',
    analysis: { label: '查看解析', body: text(analysis) },
  }
}

function valueTypesLesson(): LessonContent {
  return {
    objectives: [
      '根据示例值，说出它的 ECMAScript 语言类型和 typeof 标签。',
      '为表单或接口输入选择缺失、数组和有限数字检查。',
    ],
    blocks: [
      {
        type: 'concept',
        id: 'understand',
        title: '购物车收到了什么？',
        paragraphs: [
          text(
            '数量输入框交给你 ',
            code('"2"'),
            '，清空备注提交 ',
            code('null'),
            '，标签列表提交 ',
            code('[]'),
            '。哪些值可以直接用，哪些需要再检查？',
          ),
          text(
            '从实际收到的值开始。语言类型描述值属于哪类。',
            code('typeof'),
            ' 会给这个值一个字符串标签。再问业务是否接受这个值。',
          ),
        ],
      },
      {
        type: 'value-classifier',
        id: 'classify-values',
        title: '探索值的分类',
        prompt:
          '先对比数字 42 和字符串 "42"，再选 null、数组和函数。观察哪些值的类型或标签会重合。',
      },
      {
        type: 'quiz',
        ...response('types-understand'),
        correctFeedback: '答对了。Null 和 Object 可以共享同一个 typeof 标签。',
      },
      {
        type: 'prediction',
        ...response('types-predict'),
        sample: sample(presetSource('value-types')),
        guidance: '在运行前写下两项 typeof 标签和一项数组检查结果。',
        correctFeedback: '预测正确。接下来用单步实验核对三个结果各来自哪一行。',
      },
      {
        type: 'experiment',
        id: 'type-labels',
        experimentId: 'type-labels',
        runner: 'step-simulation',
        title: '单步核对输出',
        prompt:
          '每走一步，先看高亮的代码，再读值和语言类型。最后把三个输出与预测对照。',
        modes: ['value-types'],
      },
      {
        type: 'analysis',
        id: 'explain',
        disclosure: {
          label: '展开解析 · 三个输入怎样检查？',
          body: text(
            code('typeof raw'),
            ' 得到 "string"，因为 "2" 带引号。用 ',
            code('value === null'),
            ' 检查接口里约定的主动清空，用 ',
            code('value === undefined'),
            ' 检查缺失值。确认列表时调用 ',
            code('Array.isArray(value)'),
            '，数组与普通对象都会得到 "object" 标签。',
          ),
        },
      },
      {
        type: 'comparison-table',
        id: 'number-boundaries',
        title: '数字标签与有限数',
        headings: ['输入值', 'typeof 标签', 'Number.isFinite'],
        rows: [
          [text(code('2')), text(code('"number"')), text(code('true'))],
          [text(code('"2"')), text(code('"string"')), text(code('false'))],
          [text(code('NaN')), text(code('"number"')), text(code('false'))],
          [text(code('Infinity')), text(code('"number"')), text(code('false'))],
        ],
      },
      {
        type: 'explanation',
        id: 'number-explanation',
        paragraphs: [
          text(
            code('Number("oops")'),
            ' 得到 NaN，表示转换未得到可用数值。',
            code('1 / 0'),
            ' 得到 Infinity，表示正无穷。两者同属 Number。购物车还要检查数量是不是正整数。',
          ),
        ],
      },
      {
        type: 'quiz',
        ...response('types-compare'),
        correctFeedback:
          '答对了。Number.isFinite 同时检查 Number 类型和有限性。',
      },
      {
        type: 'explanation',
        id: 'engineering',
        title: '把检查放到输入边界',
        paragraphs: [
          text(
            '课程目录正用这个思路处理 API 响应。',
            code('shared/courses.ts'),
            ' 分别验证课程标识是字符串、时长是正整数、课节列表是数组。',
          ),
        ],
      },
      {
        type: 'quiz',
        ...response('types-transfer'),
        correctFeedback:
          '答对了。把 Array.isArray 放在读取或处理标签列表之前。',
      },
      {
        type: 'practice',
        id: 'types-practice',
        practiceId: 'types-practice',
        title: '独立实践 · 为购物车做输入分类',
        prompt: text(
          '写 ',
          code('classify(input)'),
          '，先区分 null、undefined 和数组，再用 typeof 给其余值标记。用 0、3n、null、undefined、[]、{}、() => 0 和 NaN 检查你的推演。最后用 2、"2"、2.5、NaN 和 Infinity 检验购物车的正整数数量规则。',
        ),
        responseLabel: '你的测试表、代码和推演',
        sample: sample(
          'function classify(input) {\n  // 依次检查缺失值、数组和其他值\n}',
        ),
        analysis: {
          label: '查看参考实现与自查',
          body: text(
            '样例依次得到 number、bigint、null、undefined、array、object、function 和 number。数量校验仅让 2 通过。Number.isFinite 可排除 NaN 和 Infinity，Number.isInteger 再排除小数，所以数量规则可以用 Number.isInteger 配合大于 0。',
          ),
          sample: sample(
            "function classify(input) {\n  if (input === null) return 'null'\n  if (input === undefined) return 'undefined'\n  if (Array.isArray(input)) return 'array'\n  return typeof input\n}\n\nfunction isQuantity(input) {\n  return Number.isInteger(input) && input > 0\n}",
          ),
        },
      },
      {
        type: 'summary',
        id: 'review-points',
        title: '复习与自查',
        points: [
          text('试着解释为什么 null、普通对象和数组可以得到相同标签。'),
          text('拿到输入时依次检查缺失、类型和业务约束。'),
        ],
      },
      {
        type: 'knowledge',
        id: 'continue',
        title: '把值交给变量',
        links: [{ lessonId: 'values', label: '变量、绑定与赋值' }],
      },
    ],
    actions: [
      { target: 'playground', label: '在实验室复现', preset: 'value-types' },
    ],
  }
}

export function formalLesson(
  id: FormalId,
  legacy?: LessonContent,
): LessonContent {
  if (id === 'value-types') return valueTypesLesson()
  const lesson: ModuleLesson = moduleOne[id]
  const existing = legacy?.blocks ?? []
  const oldExperiment = existing.find((block) => block.type === 'experiment')
  const modes = [...experiments[lesson.experiment]]
  const experiment: BlockOf<'experiment'> = {
    type: 'experiment',
    id: oldExperiment?.id ?? lesson.experiment,
    experimentId: lesson.experiment,
    runner: 'step-simulation',
    title: oldExperiment?.title ?? '单步验证',
    prompt: lesson.watch,
    modes,
  }
  const next =
    formalLessons[formalLessons.findIndex((entry) => entry.id === id) + 1]
  return {
    objectives: lesson.objectives,
    blocks: [
      {
        type: 'concept',
        id: 'understand',
        title: '理解 · ' + lesson.focus,
        paragraphs: [lesson.lead, ...lesson.model].map((paragraph) =>
          text(paragraph),
        ),
      },
      ...existing.filter(
        ({ type }) => type === 'concept' || type === 'explanation',
      ),
      {
        type: 'prediction',
        ...response(lesson.prediction),
        sample: sample(presetSource(modes[0])),
        guidance: '先选一个结果，写下理由，再逐步观察。',
      },
      experiment,
      {
        type: 'analysis',
        id: 'explain',
        disclosure: {
          label: '解释 · ' + lesson.why,
          body: text(lesson.explain),
        },
      },
      ...existing.filter(({ type }) => type === 'comparison'),
      {
        type: 'explanation',
        id: 'engineering',
        title: '工程中的同类问题',
        paragraphs: [text(lesson.engine)],
      },
      { type: 'quiz', ...response(lesson.transfer) },
      {
        type: 'practice',
        id: lesson.practice,
        practiceId: lesson.practice,
        title: '独立实践',
        prompt: text(lesson.task),
        responseLabel: '你的推演、代码与验证结果',
        sample: lesson.starter ? sample(lesson.starter) : undefined,
        analysis: {
          label: '查看参考实现与自查',
          body: text(lesson.answer),
          sample: sample(lesson.example),
        },
      },
      ...existing.filter(
        ({ type }) =>
          type === 'quiz' ||
          type === 'prediction' ||
          type === 'practice' ||
          type === 'summary',
      ),
      {
        type: 'summary',
        id: 'review-points',
        title: '复习与自查',
        points: lesson.review.map((point) => text(point)),
      },
      {
        type: 'knowledge',
        id: 'continue',
        title: next ? '继续学习' : '可选预习',
        links: next
          ? [{ lessonId: next.id, label: next.title }]
          : [
              { lessonId: 'scope', label: '词法作用域预习' },
              { lessonId: 'call-stack', label: '函数调用栈预习' },
            ],
      },
    ],
    actions: legacy?.actions ?? [
      { target: 'playground', label: '在实验室复现', preset: modes[0] },
    ],
  }
}
