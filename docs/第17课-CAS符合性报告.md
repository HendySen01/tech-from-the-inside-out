# 第 17 课 · 执行上下文与词法环境

2026-12-10（澳门时间），Codex 按 CAS v1.0 制作并自检。第 17 课的正式目标为「画出求值时执行上下文和环境记录」，直接先修为第 11、16 课。作者修订 2 调整关系图的位置与读图说明，避开脚本起点箭头与其他框的交叠。Neon development 保留修订 1。 [正式总纲](课程/JavaScript-from-the-Inside-Out.md) · [作者稿](../content/author/lesson-17.json)

## 目标与学习证据

| 目标                     | 学习者实际产出                                                                       | 核验                                                            |
| ------------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| 画出执行上下文和环境记录 | 在 `quote` 两条打印语句分别画出上下文、查找起点、外层记录和各绑定，说明上下文身份    | 原地参考推演逐项核对，块级切换选择题覆盖新建上下文的误解        |
| 追踪词法路径与局部绑定   | 预测 `total` 两次调用、单步比较局部值，换到 `read` 检查块内外，再用 `quote(0)` 迁移  | 课堂三题逐项检查反馈，源码行、路径、绑定和输出有独立测试        |
| 读调试器并界定引擎证据   | 在 Scope 查看两个调用的 `n`、`doubled` 和顶层 `base`，比较块内外，回答能推出何种结论 | Chrome 调试协议核对四次暂停，真实输出单独核对，测评覆盖内存误解 |

查阅 Neon development 的第 09 课 v2、第 11 课 `scope` v2、第 12 课 v2，以及仓库第 13 课 v4 和第 16 课 v2。第 09 课已教实参、形参、打印和返回，第 11 课已教词法查找、遮蔽和移动定义，第 12 课区分绑定存在与初始化，第 13 课追踪不同工厂调用及被捕获的绑定，第 16 课区分规范、引擎与宿主。第 17 课复用这些结论，在具体的求值位置把上下文的查找起点与记录的外层关系画在同一帧。完整调用栈追踪属于第 18 课。

## 技术审核

- ECMAScript 编辑草案核对于 2026-12-10。ECMAScript 代码的执行上下文含 `LexicalEnvironment`，它给 `ResolveBinding` 提供省略环境参数时的起点。`GetIdentifierReference` 用记录的 `HasBinding` 确定是否命中，未命中就递进到 `[[OuterEnv]]`。Environment Record 是规范类型，Global Environment Record 的 `[[OuterEnv]]` 为 `null`。 [执行上下文](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-execution-contexts) · [解析绑定](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-resolvebinding) · [环境记录](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-environment-records) · [标识符解析](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-getidentifierreference)
- 普通函数对象创建时存入 `[[Environment]]`。每次普通调用建立上下文和函数环境记录，由后者的 `[[OuterEnv]]` 引用该函数保存的记录。严格模式的简单参数示例可在同一函数记录展示形参与本层局部绑定。进入示例块会建立声明式记录，在同一上下文暂时切换 `LexicalEnvironment`，离开块后恢复。图省略全局记录的内部结构、其他上下文字段、宿主和声明初始化细节。 [普通函数](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ordinaryfunctioncreate) · [函数环境](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-newfunctionenvironment) · [形参与声明的实例化](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-functiondeclarationinstantiation) · [块语句](https://tc39.es/ecma262/multipage/ecmascript-language-statements-and-declarations.html#sec-block)
- 声明式 `state-steps`、关系画布、整数输入、单步、历史、预测、文本实践及折叠解析沿用现有能力。实验的源码、状态和输出由同一组输入派生。关系图高亮表示当前路径，保留的轮廓用于前后对照。图重放选中的调用片段，支持重置、切换方案及当前浏览器复原。图中的记录框是规范模型。课堂内容未加入执行任意源码的组件，真实验证走工作区已有的 QuickJS Worker。

| 实参 | `total` 两次调用 | `read` 块内、块外 |
| ---- | ---------------- | ----------------- |
| −5   | `12`, `0`        | `-10`, `-5`       |
| 0    | `12`, `10`       | `0`, `0`          |
| 3    | `12`, `16`       | `6`, `3`          |
| 5    | `12`, `20`       | `10`, `5`         |

Node.js 24.21.0 和项目 QuickJS WASM 0.32.0 的真实执行与表中数据一致。独立实践 `quote(3)` 输出 `6`、`11`，`quote(0)` 输出 `0`、`5`。样例正常结束，本课没有异常分支或自动编程题。Chrome 调试协议对两个 `total` 暂停点实测 `[n, doubled, base]` 为 `[1, 2, 10]` 和 `[3, 6, 10]`。`read` 的块内暂停时作用域链首项是 `block`，`typeof value` 是 `number`。块外从 `local` 开始，`typeof value` 是 `undefined`。调试器视图和输出可核对名字解析的推断。内存布局要单独取证。 [回归测试](../tests/author-lessons.test.ts)

## 中文教学自检

- 先给预测代码，要求圈出两次读取的 `base`。实验初始没有打印，解析和实践参考默认收起。实验后才引入规范术语；高亮路径旁有当前行、命中说明和控制台，适合按声称的路径复核答案。参数零保留查找路径，帮助把值和归属分开。
- 三题十一项选项针对读到调用者、沿用前次局部值、把进入块误当成创建上下文、把遮蔽误当成写入外层及把记录框误当成物理栈等理解。每题错误时给出可执行的排查提示，正确反馈解释原因。文本实践要求从起始代码独立画两张图，再主动展开参考，评分范围为选择题。
- 独立复核题建议把 `quote(0)` 改成 `quote(-1)`，预期打印 `-2` 和 `3`。面试可据此解释何时查找起点变了、何时外层引用改变，并指出哪些判断能通过断点核对。

## 工程与浏览器证据

- `npm run check` 通过格式、Lint、类型检查、19 个测试文件共 139 项测试和生产构建。新增回归检查正式目标、先修、两种配置的正常与边界输出、两个调用各自的参数、外层命中路径、块切换以及可复制的实践源码。
- Google Chrome 158.0.8127.108 实际打开修订 2 的完整作者课堂，以 1440、390、320 px 逐一复验。三个视口的页面滚动宽度均等于视口宽度。逐项选择三题的 11 个选项及重做，核对折叠解析、键盘激活、锚点、当前行、两种关系图、输入改变、刷新复原、重置和本地文本草稿。Studio 预览和作者课堂读取真实 Neon development 数据，答题反馈使用真实作者接口。草稿操作保存在当前账号和修订的本机浏览器存储。
- 本机证据位于 `.cache/browser/phase06b-evidence.json`，同目录有三种视口各自的 `phase06b-call-path-*.png` 和 `phase06b-block-path-*.png`。Neon 快照独立检查课程正文和评分、先前课件和审核、学习记录以及发布、生成、检索计数。 [作者课堂 v2](http://localhost:5210/workspace/classroom?draft=lesson-17&revision=2) · [Studio v2](http://localhost:5210/studio?lesson=lesson-17&tab=preview&revision=2)
- Neon development 修订 2 保留修订 1 的评分键，新增 `technical` 与 `teaching` 两条 Codex 通过记录，状态为 `pending_review`。发布、生成任务、课程检索均为 0，历史课件、审核和学习记录核对一致。独立源码审核及独立教学验收待进行。真实付费模型及课程 Search、Fetch 调用为 0。

## Phase 06B 三方验收结项

- **已验证** 据本轮交接，Codex 的 19 个测试文件、139 项测试与生产构建通过，ChatGPT 的 GitHub 独立源码审核通过，Dot 对第 17 课修订 2 的独立教学验收通过。无阻塞结项的 P0、P1。
- **已验证** Dot 核对两种实验共八组参数结果，独立推演 `quote` 的两帧，并在真实 QuickJS 核对 `quote(3)`、`quote(0)`、`quote(-1)`。独立 Google Chrome 覆盖两处调用和四次 Sources 断点。同机 ChatGPT 内置 Chromium 覆盖完整课堂交互、QuickJS、三题十一项反馈和 1440／390／320 px 精确视口。
- **待确认** P2 重复观察同一调用片段时，旧局部值和返回值会在新调用初期出现，无障碍描述未标注历史状态。P2 调试器练习缺少 Sources → Snippets 启动指引。P3 在 320 px 下关系图文字偏小，图左和右侧的方位提示会随布局失效。修订 2 保持原样。
