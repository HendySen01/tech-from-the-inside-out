import { formalLessons } from '../../../shared/javascript.ts'
import { experiments, quizzes, type QuizId } from '../../../shared/learning.ts'
import { presetSource } from '../../../shared/simulation.ts'
import type { BlockOf, TeachingLesson } from '../../../shared/teaching/schema'

type FormalId = (typeof formalLessons)[number]['id']
type GuidedLessonId = Exclude<FormalId, 'value-types'>
type LessonContent = Pick<TeachingLesson, 'objectives' | 'blocks' | 'actions'>
type ModuleLesson = {
  focus: string
  lead: string
  opening?: string
  objectives: string[]
  model: string[]
  application: { title: string; prose: string; source?: string }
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
    focus: '给 b 赋值，a 会跟着变吗？',
    lead: '起初 a 和 b 都是 1。只改 b 之后，你觉得 a 还是 1 吗？',
    opening: 'let a = 1\nlet b = a\nb = 2\nconsole.log(a, b)',
    objectives: [
      '读懂一行赋值先读什么、最后写到哪里。',
      '区分给变量换值和给对象属性换值。',
    ],
    model: [
      '把绑定想成「名字对应当前值」。第二行先查 a 对应的值，再用读到的 1 初始化 b。第三行只把 b 对应的值换成 2。',
      '试着把第三行换成 a = 9。这回只有 a 变，b 仍是之前读到的 1。',
    ],
    experiment: 'primitive-values',
    watch:
      '看完第 2 行后先停住，在图上写下 a、b 的值，再执行第 3 行。最后把写入 b 的动作与读取 a 的动作分开描述。',
    why: '为什么写 b 之后 a 还是 1？',
    explain:
      '第 2 行读出的是当时的 1。第 3 行的左边是 b，所以只有 b 换了值。初始化完成后，再读 b 不必回头找 a。',
    application: {
      title: '什么时候用 let，什么时候用 const？',
      prose:
        '同一个名字需要换值时，用 let。const 初始化后不能再给这个名字赋值。若它保存的是普通对象，像 box.count = 2 这样的写法仍可修改可写属性，因为左边写的是属性。',
      source:
        'const box = { count: 1 }\nbox.count = 2\n// box = { count: 2 } 会报错',
    },
    practice: 'binding-practice',
    task: '写下每行执行后的 base 和 draft。再加两行：先记住编辑后的值，再把 draft 恢复成最初的值。写出初始化、编辑、恢复后的结果。',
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
    focus: '字符串能就地改成大写吗？',
    lead: '调用 toUpperCase() 以后，再读 text 会得到什么？把它与修改对象的 text 属性比较。',
    opening:
      "const text = 'go'\nconsole.log(text.toUpperCase(), text)\n\nconst box = { text: 'go' }\nconst other = box\nother.text = 'GO'\nconsole.log(box.text, other.text)",
    objectives: [
      '解释为什么字符串方法会返回另一个值。',
      '从两处读取同一个对象，判断属性更新后会看到什么。',
    ],
    model: [
      '第一组打印 GO 和 go。原始值不可变，意思是手里的字符串 go 不会被改写。toUpperCase() 返回大写结果，原来的 text 仍是 go。',
      '第二组两次都打印 GO。box 和 other 找到的是同一个对象。写入 other.text 换掉了属性保存的值，原来的字符串 go 本身依然没变。',
    ],
    experiment: 'value-vs-property',
    watch:
      '比较第 5 行的变量赋值与第 6 行的属性赋值。说出旧文本、当前文本和对象中的文本各来自哪里。',
    why: '哪一行在写对象？',
    explain:
      '第 5 行换的是变量 label 的值。第 6 行换的是 A 的 label 属性。oldLabel 手里还是 "draft"，settings 和 shared 都指向 A，因此从 settings 读到 "archived"。',
    application: {
      title: '保留输入框里的原文',
      prose:
        '做文本预览时，可以同时保留原文 raw 和整理后的 raw.trim()。如果要把整个对象留作待比较的旧版，只起一个新名字仍会让两边共用同一个对象。',
    },
    practice: 'primitive-practice',
    task: "给示例添加 title = title.trim() 和 alias.title = 'published'。预测 before、title、editor.title 各是什么。再补一行让空格修剪后的标题写回 editor，解释为什么需要显式写入。",
    starter:
      "let title = ' draft '\nconst before = title\nconst editor = { title }\nconst alias = editor",
    answer:
      'before 保存含空格的原始字符串，title 是 draft，editor.title 先变为 published。显式执行 editor.title = title 后，属性才会成为修剪后的 draft。',
    example:
      "title = title.trim()\nalias.title = 'published'\nconsole.log(JSON.stringify(before), title, editor.title)\neditor.title = title",
    review: [
      '记录一个字符串，就能保留当时的值。记录一个对象时，先问还有谁能修改它。',
      '拿到新的字符串后，看看它有没有被保存，又保存到了哪里。',
    ],
    prediction: 'primitive-predict',
    transfer: 'primitive-transfer',
  },
  conversion: {
    focus: '同一个加号，为什么会有两种结果？',
    lead: '下面三行各得到什么？注意引号，也留意 Number() 转换发生在加号之前还是之后。',
    opening: '2 + 1\n"02" + 1\nNumber("02") + 1',
    objectives: [
      '根据操作数的类型，推算拼接、加法和比较的结果。',
      '把可接受的文字转成数字，区分空白和零。',
    ],
    model: [
      '结果依次是 3、"021"、3。第二行的一侧是字符串，数字 1 被转成 "1" 再拼接。第三行先用 Number 得到数字 2，然后做加法。',
      '比较也要看运算符。这里用 === 比较 "02" 和 2，会因类型不同得到 false。换成 ==，这个组合会先把字符串转成数字。',
      '几种数值值得单独记：NaN === NaN 是 false，Object.is(NaN, NaN) 是 true。+0 === -0 是 true，Object.is(+0, -0) 是 false。',
    ],
    application: {
      title: '处理输入框里的空白和零',
      prose:
        '文本输入框的 value 是字符串。若空白代表没填，要先拒绝空白，因为 Number("") 和 Number("  ") 都得到 0。再按字段要求检查格式和范围，例如只接受十进制整数。',
    },
    experiment: 'input-conversion',
    watch:
      '逐步记录 raw、joined、count 的类型。在最后一步之前写下 === 与 == 各自的判断理由。',
    why: '为什么这里的两个相等结果不同？',
    explain:
      'Number(raw) 得到数字 2，raw 仍保存 "02"。因此 raw === count 是 false。raw == count 在这个字符串与数字的组合中，先把字符串转成数字，结果是 true。',
    practice: 'conversion-practice',
    task: "写 parseQuantity(raw)，允许纯十进制字符串和前导零，拒绝空白、负数、小数、指数及超过 99 的数字。用 '0'、'02'、' '、'1e1'、'100' 写输入和预期结果。说明 Number(raw) 单独使用会漏掉哪两类情况。",
    answer:
      "先用正则限制纯十进制，再转换并校验范围。'0' 与 '02' 得到 0 和 2。空白、指数和 100 拒绝。只用 Number 会把空白算作 0、把 1e1 算作 10。转换之后还要检查是否超过 99。",
    example: `function parseQuantity(raw) {
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) return null
  const count = Number(raw)
  return Number.isSafeInteger(count) && count <= 99 ? count : null
}`,
    review: [
      '先写类型和运算符，再预测会触发的转换。',
      '写好允许的格式和数值范围，再分别拿空白和零来检查。',
    ],
    prediction: 'conversion-predict',
    transfer: 'conversion-transfer',
  },
  references: {
    focus: '两个名字能找到同一个对象吗？',
    lead: '改完 b.count 后去读 a.count，读到的是原来的 1，还是刚写入的 2？先找出有几个对象。',
    opening:
      'const a = { count: 1 }\nlet b = a\nb.count = 2\nconsole.log(a.count)',
    objectives: [
      '在图上沿变量找到对象，指出属性究竟改在哪里。',
      '用 === 判断两个变量是否指向同一个对象。',
    ],
    model: [
      '两条箭头终点相同，图里就只有一个对象。这个「是不是同一个对象」的区别叫对象身份。图中的字母只是给对象起的标签。',
      '相反，两次写出 { count: 1 } 会各创建一个对象。即使两边属性一模一样，拿这两个对象做 === 比较，结果也是 false。',
    ],
    experiment: 'reference-operations',
    watch:
      '三种模式从同一个初值开始。对每种模式先预测两项输出，再把差异分别归到修改属性、新建对象或重新绑定。',
    why: '怎样分辨属性修改与重新绑定？',
    explain:
      '看等号左边。b.count 先沿 b 找对象，再往那个对象写属性。b = { count: 2 } 写的是变量 b，只有 b 的箭头改了方向。',
    application: {
      title: '让表格草稿有自己的对象',
      prose:
        '编辑表格的一行时，如果草稿变量直接拿到原行对象，草稿里改字段就会改到原行。这个例子只改一个数字字段，可以先建立新的外层对象。',
    },
    practice: 'identity-practice',
    task: '从 original 和 editor 共享开始，先写一条修改 editor.count 的语句，再写一条只让 editor 指向新对象的语句。逐步预测 original.count、editor.count、original === editor。把原本期望仅更新草稿的第一步改成安全写法。',
    starter: 'const original = { count: 1 }\nlet editor = original',
    answer:
      '两边还指向同一个对象时，改属性会让两边都读到新值。要从第一次编辑就隔开，先给 editor 一个新对象。本例只改 count 这一层，所以复制外层就够了。',
    example:
      'editor = { ...original, count: 2 }\nconsole.log(original.count, editor.count, original === editor)',
    review: [
      '给每个新对象标一个新身份。先判左侧是名字还是属性。',
      '两个对象就算内容相同，=== 也只看它们是不是同一个对象。',
    ],
    prediction: 'identity-predict',
    transfer: 'identity-transfer',
  },
  copies: {
    focus: '复制了外层，为什么里面还会一起变？',
    lead: '展开 a 得到 b。分别比较 a 和 b、a.meta 和 b.meta，猜猜两次比较会不会给出相同答案。',
    opening:
      'const a = { meta: { count: 1 } }\nconst b = { ...a }\nconsole.log(a === b, a.meta === b.meta)',
    objectives: [
      '画出展开前后的外层对象和内层对象。',
      '用 === 分别检查两层，再验证原值是否保留。',
    ],
    model: [
      '第一项是 false，第二项是 true。展开创建了新的外层对象，但把 meta 的值原样放进去。两个 meta 于是指向同一个对象。这就是「浅」的意思。',
      '把 meta 也展开一次，再改 count。现在两条箭头各有终点，原来的 count 就能保留下来。',
    ],
    application: {
      title: '项目里怎样替换一条学习记录？',
      prose:
        '例如 src/learning/sync.ts 更新一条学习记录时，先浅拷贝整份记录表，再在副本里替换对应键。这次改动只在外层，其他条目的值可以沿用。',
      source: 'const next = { ...records.value }',
    },
    experiment: 'nested-copying',
    watch:
      '写入前，先看两个外层和两个 meta 是怎么连的。再切换到第二种模式，找出哪条箭头改了方向。',
    why: '外层不同，为什么两边还会同时变化？',
    explain:
      '浅拷贝里，两条 meta 箭头都指向 C。写的是 C.count，所以两边都读到 2。复制 meta 后，b.meta 指向 D，原对象 C 的 count 仍是 1。',
    practice: 'spread-practice',
    task: '创建一个新布局，只改 font.size。用三个比较分别检查外层、font 和 colors 是否还是原来的对象。如果还要改 colors.bg，需要多复制哪一层？',
    starter: "const layout = { font: { size: 14 }, colors: { bg: 'dark' } }",
    answer:
      '新根与新 font 均不同，colors 暂时同一。要改背景色时再复制 colors，保持旧对象可独立读取。只检查根的身份不足以证明 font 的隔离。',
    example:
      'const draft = { ...layout, font: { ...layout.font, size: 16 } }\nconsole.assert(draft !== layout)\nconsole.assert(draft.font !== layout.font)\nconsole.assert(draft.colors === layout.colors)',
    review: [
      '对象展开复制一层自有可枚举属性值，嵌套值可以保留原身份。',
      '检查副本时，既比较对象身份，也读一遍原来的属性值。',
    ],
    prediction: 'spread-predict',
    transfer: 'spread-transfer',
  },
  'deep-copy': {
    focus: '只改一处，需要复制多少？',
    lead: '下面两行都能得到一个新对象。若接着修改旧 view 的 theme，snapshot.theme 和 next.theme 分别会看到什么？',
    opening:
      'const view = { meta: { count: 1 }, theme: { dark: true } }\nconst snapshot = structuredClone(view)\nconst next = { ...view, meta: { ...view.meta, count: 2 } }',
    objectives: [
      '看图说出快照和不可变更新分别复制了哪些对象。',
      '用身份比较和旧值检查，验证要保留的状态。',
    ],
    model: [
      'snapshot 里的 meta 和 theme 都是新对象。next 只新建外层和 meta，theme 仍沿用旧对象。这种做法叫不可变更新：构造新状态，并让旧状态保留原值。',
      '新旧状态沿用同一个 theme，叫结构共享。它们要继续保留各自的旧状态，就要在改 theme 时同样复制这条路径。',
    ],
    application: {
      title: '哪些数据适合做撤销快照？',
      prose:
        '做撤销快照时，先确认数据能否由浏览器的 structuredClone 复制。它支持 Date、Map 和循环引用，遇到函数会抛出 DataCloneError。用 JSON 序列化再读回来则会把 Date 变成字符串，还会因循环引用报错。要保存复杂对象时，可先挑出业务真正需要的数据。',
    },
    experiment: 'snapshot-path',
    watch:
      '走到第 3 行后，分别沿 view、snapshot、next 找到各自的 meta 和 theme。第 4 行故意修改旧 meta，看看哪些卡片上的 count 会动。',
    why: '为什么两个 count 独立，theme 却仍然共享？',
    explain:
      'view、snapshot 和 next 的 meta 分别是 B、E 和 H。改 B 只会改变 view 读到的 count。theme 则要另看：view 和 next 都指向 C，snapshot 指向 F。',
    practice: 'deep-practice',
    task: '写 saveUndo，保存一份独立的 prefs 和 billing。再写 updateRate，只更新 billing.rate，继续沿用 prefs。比较新旧对象和值来验证结果。如果状态里还有函数或 DOM 节点，快照需要先挑出哪些数据？',
    starter: 'const state = { prefs: { dark: true }, billing: { rate: 2 } }',
    answer:
      '先限定快照为兼容的数据形状。structuredClone 为 prefs 和 billing 建立独立对象。更新只替换根和 billing，旧 rate 保持 2，prefs 共享。函数或 DOM 节点不应直接放进该克隆数据，应用可提取纯数据。',
    example:
      'const saveUndo = (state) => structuredClone(state)\nconst updateRate = (state, rate) => ({\n  ...state,\n  billing: { ...state.billing, rate },\n})\nconst undo = saveUndo(state)\nconst next = updateRate(state, 3)\nconsole.assert(undo.prefs !== state.prefs && undo.billing !== state.billing)\nconsole.assert(next.prefs === state.prefs && state.billing.rate === 2)',
    review: [
      '做快照前，先确认要保存哪些数据、各自能否克隆。',
      '只改一个字段时，沿路径逐层复制。以后要改共享分支时也先复制。',
    ],
    prediction: 'deep-predict',
    transfer: 'deep-transfer',
  },
  check: {
    focus: '一处修改，两个错误',
    lead: '购物车里原来有 1 件商品。把草稿数量改成 "02"，还没按保存，原数量却变成了 2。另一个测试里，清空输入框又被当成了填 0。试着逐个找到原因。',
    objectives: [
      '追踪输入变成了什么值，以及这个值被写到哪里。',
      '独立修复草稿，并用反例检查旧状态。',
    ],
    model: [
      '先看值：记下输入的类型，判断是否允许，再算出要写的数字。Number("02") 得到 2；Number("") 也会给出数字 0，所以空白要先检查。',
      '再找位置：沿 draft.item 找到商品，然后问 saved.item 是否也到了同一个对象。画清这两条路线，就知道该在哪一层创建副本。',
    ],
    experiment: 'cart-draft',
    watch:
      '走到第 3 行先停一下：下一行要写入什么值？从 draft.item 沿图找到写入的对象，再沿 saved.item 查一遍。',
    why: '改了草稿，原购物车为什么也变了？',
    explain:
      'Number("02") 已经给出了正确的数字，问题出在两份购物车共用商品 C。先把输入检查好，再创建新的外层和新的商品，最后把数字放到新商品上。',
    application: {
      title: '用两组测试抓住两个错误',
      prose:
        '把两类错误分别写成测试：空白输入必须被拒绝，合法输入只能更新草稿。第二项要同时检查旧数量、草稿数量和两个 item 的身份，单看返回结果会漏掉原数据被改的问题。',
    },
    practice: 'cart-practice',
    task: "编写 editQuantity(saved, raw)。接受 '0' 到 '99' 的纯十进制字符串并允许前导零，失败返回 null。保留 saved 及原 item 的属性值。用 '02'、'0'、' '、'100'、'2x' 写测试，并判断 draft.item !== saved.item。扩展题：如果 shipping 也允许编辑，说明还需要复制哪个对象。",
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
      '用空白和 "0" 检查输入规则，用 "02" 检查转换和更新。',
      '同时检查新数量和旧数量。用 === 确认两条 item 路线是否分开。',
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
    question: '如果要给 draft 换一份草稿，对 const 的哪种说法正确？',
    hint: '区分声明时初始化、后续赋值与属性写入。',
    analysis:
      'const 声明时初始化，之后不能重绑。要替换绑定可选择 let，对象是否能改属性取决于对象和属性本身。',
  },
  'primitive-predict': {
    question: 'oldLabel、label 与 settings.label 的值各是什么？',
    hint: '先看 label 换值时谁会变，再看 shared.label 改的是哪个对象。',
    analysis:
      'oldLabel 留着 "draft"，label 换成了 "saved"。settings 读到 "archived"，因为它和 shared 指向同一个 A。',
  },
  'primitive-transfer': {
    question: "执行 const text = 'go'; text.toUpperCase() 时会怎样？",
    hint: '想想表达式的返回值是否写入了绑定。',
    analysis: 'toUpperCase 返回 GO。未保存返回结果时，text 仍然保存字符串 go。',
  },
  'conversion-predict': {
    question: '最后一行依次会打印什么？',
    hint: '先做 Number，再分别判断两种比较有无转换。',
    analysis:
      '加号拼出字符串 "021"。count 是数字 2，所以 count === 2 成立。raw 仍是字符串，和 count 用 === 比较是 false，用 == 比较则是 true。',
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
      '展开创建了新外层，所以第一项是 false。两个 meta 仍指向同一个对象，第二项是 true。往这个对象写入 2，两边都能读到。',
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
    analysis:
      '复制从根到所改字段的对象路径。把新值放入复制出来的分支，其他分支可以保持共享。',
  },
  'cart-predict': {
    question: '草稿修改后，已提交数量与草稿数量各是多少？',
    hint: '分别跟踪 Number(input) 和写入目标的对象身份。',
    analysis:
      'Number 将字符串转换成数字 2。草稿只复制了外层，写入的商品对象被两边共同读取。',
  },
  'cart-transfer': {
    question: '哪种保存方案同时保护旧状态和数量类型？',
    hint: '先判断数量是否合规，再找出写入的商品是哪一个。',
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
    correctFeedback: '答对了。试着说说理由，再展开解析核对。',
    analysis: { label: '查看解析', body: text(analysis) },
  }
}

function valueTypesLesson(): LessonContent {
  return {
    objectives: [
      '辨认 JavaScript 的七种原始类型和 Object 类型。',
      '解释 typeof 的结果，选择合适的方法检查数组和有限数字。',
    ],
    blocks: [
      {
        type: 'concept',
        id: 'understand',
        title: '为什么 2 + 3 和 "2" + 3 不一样？',
        paragraphs: [
          text(
            '先猜结果。两个式子的区别只是一对引号，为什么会影响加号的行为？',
          ),
        ],
      },
      {
        type: 'code',
        id: 'first-example',
        sample: sample('2 + 3    // 5\n"2" + 3  // "23"'),
      },
      {
        type: 'explanation',
        id: 'type-model',
        paragraphs: [
          text(
            '第一行的两个值都是数字。第二行的 ',
            code('"2"'),
            ' 是字符串，于是这里的加号把两段文本拼起来。类型帮助我们预测值会怎样参与运算。',
          ),
          text(
            'ECMAScript 是定义 JavaScript 语言规则的标准。它把值分成七种原始类型和 Object。',
            code('typeof'),
            ' 是一种观察手段，结果是字符串，和标准里的类型名称并非一一对应。',
          ),
        ],
      },
      {
        type: 'value-classifier',
        id: 'classify-values',
        title: '探索值的分类',
        prompt:
          '点选数字和字符串，沿亮起的路径找类型。再比较 null、数组和函数：它们的语言类型与 typeof 结果各是什么？',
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
          label: '为什么会出现 string、object 和 true？',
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
        title: 'typeof 能排除 NaN 和无穷大吗？',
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
            ' 得到 Infinity，表示正无穷。两者同属 Number，却都过不了 Number.isFinite 检查。',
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
        title: '接口数据到手后，先检查什么？',
        paragraphs: [
          text(
            '拿到课程目录后，先确认各字段能按预期使用。',
            code('shared/courses.ts'),
            ' 检查课程标识是否是字符串、时长是否为正整数、课节列表是否为数组。三项条件各自有具体用途。',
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
        title: '独立练习：给传入的值分类',
        prompt: text(
          '写 ',
          code('classify(input)'),
          '，让 null、undefined 和数组各有自己的标签，其余值用 typeof。用 0、3n、null、undefined、[]、{}、() => 0 和 NaN 检查结果。再写一条只接受正整数数量的规则，用 2、"2"、2.5、NaN 和 Infinity 来检验。',
        ),
        responseLabel: '你的测试表、代码和推演',
        sample: sample(
          'function classify(input) {\n  // 依次检查缺失值、数组和其他值\n}',
        ),
        analysis: {
          label: '查看参考解法',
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
    title: '单步观察',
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
        title: lesson.focus,
        paragraphs: [text(lesson.lead)],
      },
      ...(lesson.opening
        ? [
            {
              type: 'code' as const,
              id: 'first-example',
              sample: sample(lesson.opening),
            },
          ]
        : []),
      {
        type: 'explanation',
        id: 'model',
        paragraphs: lesson.model.map((paragraph) => text(paragraph)),
      },
      {
        type: 'prediction',
        ...response(lesson.prediction),
        sample: sample(presetSource(modes[0])),
        guidance: '选出你预期的结果，想好理由，再用下面的实验核对。',
      },
      experiment,
      {
        type: 'analysis',
        id: 'explain',
        disclosure: {
          label: lesson.why,
          body: text(lesson.explain),
        },
      },
      ...existing.filter(
        ({ type }) => type === 'concept' || type === 'explanation',
      ),
      ...existing.filter(({ type }) => type === 'comparison'),
      {
        type: 'explanation',
        id: 'engineering',
        title: lesson.application.title,
        paragraphs: [text(lesson.application.prose)],
      },
      ...(lesson.application.source
        ? [
            {
              type: 'code' as const,
              id: 'application-example',
              sample: sample(lesson.application.source),
            },
          ]
        : []),
      { type: 'quiz', ...response(lesson.transfer) },
      {
        type: 'practice',
        id: lesson.practice,
        practiceId: lesson.practice,
        title: '独立实践',
        prompt: text(lesson.task),
        responseLabel: '写下你的推理和代码',
        sample: lesson.starter ? sample(lesson.starter) : undefined,
        analysis: {
          label: '查看参考解法',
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
