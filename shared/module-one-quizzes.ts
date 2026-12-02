export const moduleOneQuizzes = {
  'types-understand': {
    lesson: 'value-types',
    title: '标签相同，类型也相同吗？',
    options: [
      { id: 'both-object', label: '都是 Object，因为标签都是 "object"' },
      { id: 'null-and-object', label: '分别是 Null 和 Object，标签相同' },
      { id: 'both-null', label: '都是 Null，因为二者都不含业务数据' },
    ],
  },
  'types-compare': {
    lesson: 'value-types',
    title: '哪种检查只接受有限的数字？',
    options: [
      { id: 'check-type', label: "typeof input === 'number'" },
      { id: 'check-nan', label: '!Number.isNaN(input)' },
      { id: 'check-finite', label: 'Number.isFinite(input)' },
    ],
  },
  'types-predict': {
    lesson: 'value-types',
    title: '先做预测',
    options: [
      { id: 'number-null-true', label: 'number null true' },
      { id: 'string-object-true', label: 'string object true' },
      { id: 'string-object-false', label: 'string object false' },
    ],
  },
  'types-transfer': {
    lesson: 'value-types',
    title: '怎样确认它是数组？',
    options: [
      { id: 'typeof-array', label: "typeof input === 'array'" },
      { id: 'typeof-object', label: "typeof input === 'object'" },
      { id: 'array-check', label: 'Array.isArray(input)' },
    ],
  },
  'binding-predict': {
    lesson: 'values',
    title: '先做预测',
    options: [
      { id: 'one-two', label: '1 2' },
      { id: 'two-two', label: '2 2' },
      { id: 'one-one', label: '1 1' },
    ],
  },
  'binding-transfer': {
    lesson: 'values',
    title: '这个变量需要换值吗？',
    options: [
      { id: 'later-write', label: 'const 声明后允许一次独立赋值' },
      { id: 'freeze-all', label: 'const 会冻结其绑定的所有对象' },
      { id: 'initialize-once', label: '先初始化 const，之后不能重绑' },
    ],
  },
  'primitive-predict': {
    lesson: 'primitive-object',
    title: '先做预测',
    options: [
      { id: 'draft-saved-archived', label: 'draft saved archived' },
      { id: 'saved-saved-archived', label: 'saved saved archived' },
      { id: 'draft-archived-saved', label: 'draft archived saved' },
    ],
  },
  'primitive-transfer': {
    lesson: 'primitive-object',
    title: '大写结果去了哪里？',
    options: [
      { id: 'overwrite-string', label: '原字符串的字符被原地改写' },
      { id: 'new-string', label: '原字符串不变，方法返回新值' },
      { id: 'prevent-method', label: 'const 会阻止字符串的方法返回' },
    ],
  },
  'conversion-predict': {
    lesson: 'conversion',
    title: '先做预测',
    options: [
      { id: 'addition', label: '3 true true true' },
      { id: 'no-conversion', label: '021 false true false' },
      { id: 'joined', label: '021 true false true' },
    ],
  },
  'conversion-transfer': {
    lesson: 'conversion',
    title: '怎样区分空白和零？',
    options: [
      { id: 'reject-empty', label: '先排除空白，再转换并校验整数' },
      { id: 'boolean-test', label: '只看 Boolean(raw)' },
      { id: 'numeric-only', label: '先 Number(raw)，只检查结果大于等于 0' },
    ],
  },
  'identity-predict': {
    lesson: 'references',
    title: '先做预测',
    options: [
      { id: 'one-two', label: '1 2' },
      { id: 'two-two', label: '2 2' },
      { id: 'one-one', label: '1 1' },
    ],
  },
  'identity-transfer': {
    lesson: 'references',
    title: '属性一样，就是同一个对象吗？',
    options: [
      { id: 'same-shape', label: 'true，形状相同' },
      { id: 'same-properties', label: 'true，属性值相同' },
      { id: 'different', label: 'false，两个对象有各自的身份' },
    ],
  },
  'spread-predict': {
    lesson: 'copies',
    title: '先做预测',
    options: [
      { id: 'shared', label: 'false true / 2 2' },
      { id: 'same-root', label: 'true true / 2 2' },
      { id: 'new-both', label: 'false false / 1 2' },
    ],
  },
  'spread-transfer': {
    lesson: 'copies',
    title: '展开会复制哪些属性？',
    options: [
      { id: 'all-properties', label: '所有属性和原型' },
      { id: 'own-enumerable', label: '自身可枚举属性值' },
      { id: 'primitive-only', label: '只保留原始值属性' },
    ],
  },
  'deep-predict': {
    lesson: 'deep-copy',
    title: '先做预测',
    options: [
      { id: 'three-two-false', label: '3 2 false' },
      { id: 'one-three-false', label: '1 3 false' },
      { id: 'one-two-true', label: '1 2 true' },
    ],
  },
  'deep-transfer': {
    lesson: 'deep-copy',
    title: '怎样让没改过的主题继续共享？',
    options: [
      { id: 'json-roundtrip', label: '对全部对象执行 JSON 往返' },
      { id: 'copy-path', label: '新建根和被改的分支，保留未变分支' },
      { id: 'mutate-old', label: '直接改旧分支，再复制根' },
    ],
  },
  'cart-predict': {
    lesson: 'check',
    title: '先做预测',
    options: [
      { id: 'two-two', label: '2 2' },
      { id: 'one-two', label: '1 2' },
      { id: 'one-string', label: '1 02' },
    ],
  },
  'cart-transfer': {
    lesson: 'check',
    title: '哪种修改能保住旧数量？',
    options: [
      { id: 'root-only', label: '只复制购物车根对象' },
      { id: 'direct-write', label: '直接给旧商品写入字符串' },
      { id: 'validate-and-copy', label: '校验输入后创建新的商品对象' },
    ],
  },
} as const
