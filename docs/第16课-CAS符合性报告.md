# 第 16 课 · CAS 符合性审查

## Phase 06A.1 作者修订 v2

Codex 按 CAS v1.0 复核第 16 课。保留正式目标、第 09 课先修、九个原内容块和两道题的评分键，在解释环节新增一幅关系图。Node.js 观察标明 v24.21.0 普通模块进程。逐步实验重放历史实测轨迹，编程练习则由 QuickJS Worker 真实执行学习者源码。 [v2 作者稿](../content/author/lesson-16-v2.json)

### 声明式判分复核

在 `97c6a53` 复现起始代码 1/6，参考及三种写死 `false` 的解法均 6/6。旧版的函数正例只在独立工程脚本里执行，六个课堂用例中的 `timer` 和 `fetch` 预期全为 `false`。练习 v2 保留原用例 ID，增加 `timer-function` 和 `fetch-function`。测试协议 v2 由执行器在每个 QuickJS guest 内为指定对象创建真实函数，直接调用会抛出固定异常。对捕获该异常并继续返回正确结果的实现，此计划无法判定调用发生。 [共享协议](../shared/teaching/coding-challenge.ts) · [课堂引擎回归](../tests/coding-challenge.test.ts)

| 实现                             | 通过 | 失败用例 ID                                                                                   | 原因                                  |
| -------------------------------- | ---- | --------------------------------------------------------------------------------------------- | ------------------------------------- |
| 参考解                           | 8/8  | 无                                                                                            | 四项能力分别按契约判断                |
| 起始代码                         | 1/8  | `node-shaped`、`empty`、`mixed`、`wrong-types`、`quickjs`、`timer-function`、`fetch-function` | 对象标记写死，遗漏两个函数正例        |
| `timer` 写死 `false`             | 7/8  | `timer-function`                                                                              | 漏报计时器函数                        |
| `fetch` 写死 `false`             | 7/8  | `fetch-function`                                                                              | 漏报 fetch 函数                       |
| 两项都写死 `false`               | 6/8  | `timer-function`、`fetch-function`                                                            | 漏报两个函数                          |
| 把真值当成函数                   | 6/8  | `mixed`、`wrong-types`                                                                        | 数字、布尔值、对象或字符串被误判      |
| `timer` 写死 `true`              | 1/8  | `browser-shaped`、`node-shaped`、`empty`、`mixed`、`wrong-types`、`quickjs`、`fetch-function` | 未提供计时器函数时仍报告存在          |
| 对调两个函数检测                 | 6/8  | `timer-function`、`fetch-function`                                                            | 分别误读另一个属性                    |
| 忽略传入的 `host`                | 3/8  | `browser-shaped`、`node-shaped`、`mixed`、`timer-function`、`fetch-function`                  | 只从真实 guest 的全局对象读取         |
| 将 `null` 视为有效 `document`    | 7/8  | `wrong-types`                                                                                 | 未排除 `typeof null` 的 `object` 结果 |
| 直接调用探测到的函数且未捕获异常 | 6/8  | `timer-function`、`fetch-function`                                                            | 测试函数抛错，两个用例未完成断言      |

夹具元数据独立于 JSON。非法类型、未知种类、额外源码、超限数据和属性冲突均被拒绝。验证函数状态在用例间隔离，来宾全局的 DOM、计时器和网络没有新增接口。第 06、13 课和 Phase 05B 的 v1 用例无需迁移。 [自动化回归](../tests/coding-challenge.test.ts)

### 中文教学自检

- 保留先预测再运行的顺序。逐步显示代码行、类型和输出。完成两个实验方案后可以在原地对照最终帧，未完成方案继续隐藏输出。切换及重置当前步骤后仍可查看已完成观察。清除记录与刷新会清空已完成观察。 [通用实验组件](../src/teaching/ConfiguredLabBlock.vue)
- 关系箭头分别表达「实现语言规范」和「宿主使用引擎并提供 API」。Chrome 网页与 Node.js 两个节点指向 V8。项目隔离环境节点指向 QuickJS，并说明文本输出由项目接入。图位于预测和实验之后。
- 编程反馈提示检查方向，控制台保留原始错误。学员能用返回值和类型解释为什么检测到函数仍需核对来源、契约和权限。测试函数用于检验类型，以及直接调用导致异常的行为。

### Chrome、Studio 与作者稿

- Chrome 158.0.8127.108 在 1440、390、320 px 打开 Neon development 作者课堂修订 2。三个视口均执行起始、参考及三种写死 `false` 的解法，结果与矩阵相符。核对语法错误、运行异常、主动停止、编辑使结果失效、独立原地展开、恢复输入、对照保留和清除、第三个方案揭示条件、刷新边界、关系图，以及页面无横向溢出。桌面核对超时，两个窄屏用键盘跳到当前练习的测试结果。学习记录保存使用本地测试响应，课件与 Studio 读取使用真实 development 数据。
- Studio 编辑器使用真实 Worker 验证起始与参考实现。修改测试计划加入额外源码字段时，配置校验拦截验证入口。浏览器仍可读取修订 1 的六个用例。自动化包含 19 个测试文件的 137 项测试，`npm run check` 通过格式、Lint、类型和生产构建。
- 修订 2 由现有作者入口追加，写入前后比对修订 1 内容、评分键、审核及关联计数。版本化练习为 2，测试计划协议为 2。技术和中文教学各有一条 Codex 自检通过记录，作者稿停在待审核。 [作者课堂](http://localhost:5209/workspace/classroom?draft=lesson-16&revision=2) · [Studio](http://localhost:5209/studio?lesson=lesson-16&tab=preview&revision=2)
- 本机证据位于 `.cache/browser/phase06a1-evidence.json` 和同前缀的 `challenge`、`syntax`、`compare`、`diagram` 截图。独立源码审核与 Dot 浏览器复验待完成，课程未正式发布。

### Phase 06A.1 三方验收结项

- Codex 工程验收通过 137 项测试及生产构建。ChatGPT 在 GitHub 独立审核 `4dd8a30c555a3cf33db0c671c527e3b9496fc00b` 源码并通过。Dot 独立浏览器教学复验通过。独立结论按用户在 Phase 06B 的交接记录登记。
- Dot 在独立 Google Chrome 检查开场预测和 Chrome 方案观察，在同一台电脑的 ChatGPT 内置 Chromium 完成全套判分及 1440、390、320 px 精确视口检查。起始代码 1/8，参考解 8/8，`timer` 或 `fetch` 单项写死 `false` 各 7/8，两项写死 6/8。直接调用模拟函数且未捕获异常时，两个函数正例报告运行异常。
- Dot 确认三环境观察保留、对照揭示条件、关系图、中文错误反馈、编辑使结果失效及移动端导航。无未解决的 P0、P1。第 16 课当前作者修订仍为 2。
- 后续待办包括 P2 环境对照探测项短标签、P3「传入书写函数」措辞与特殊 `SyntaxError` 分类边界。刷新清空实验观察。捕获模拟函数异常并返回正确结果的实现仍可能通过。真实学习记录写入和发布后访客导入保留为既有端到端验收项。

## Phase 06A 历史记录 v1

课件为「运行环境与宿主 API」v1，按 CAS v1.0 由 Codex 制作和复核。总纲先修为第 09 课。本课从两行代码的输出切入，逐步比较语言规则、引擎和宿主能力。 [正式总纲](课程/JavaScript-from-the-Inside-Out.md) · [作者稿](../content/author/lesson-16.json)

## 目标与证据

| 目标                                  | 学习产出                                                                                       | 验收依据                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 区分 ECMAScript、浏览器和 Node 的职责 | 对同一份代码写出三套预测，解释 Math 和 document 的来源。在文字实践中把 JSON 运算与显示动作拆开 | 预测第二项成立。JSON.stringify 归语言规范，浏览器 DOM 归宿主，调用者可为同一纯函数选择不同输出方式                 |
| 解释宿主能力和语言内置的探测差异      | 切换三个方案，记录六行结果，找出相同内置和共同提供的 API                                       | 两项计算输出相同。document、process 分别只在一个实测宿主出现，fetch 和 setTimeout 同时出现在 Chrome 网页和 Node.js |
| 编写可复用的能力检测并说明隔离边界    | 修复 inspectCapabilities，解释形参遮蔽、回调能力和项目 QuickJS 为何能运算                      | 六个声明用例覆盖对象、缺失、同名值、null、同时存在和真实 guest。独立 QuickJS 检查以抛错函数作输入，确认仅检测类型  |

## 技术复核

- 2026-12-10 澳门时间，实测 Chrome 158.0.8127.108 网页上下文、Node.js v24.21.0 的普通模块进程，以及项目 QuickJS 同步 WASM 封装 0.32.0。通过 `typeof` 读取名字，以及运行 `Math.max(2, 5)` 和 `JSON.stringify([2, 5])`，独立核对三条六步轨迹。版本和上下文是结果的适用范围。 [自动核验](../tests/author-lessons.test.ts)
- 四个宿主名字按 document、process、setTimeout、fetch 的顺序。Chrome 得到 `object、undefined、function、function`，Node.js 得到 `undefined、object、function、function`，项目 QuickJS 得到四个 `undefined`。三者都得到数字 `5` 与字符串 `[2,5]`。模拟在输出中用引号标记字符串，控制台的真实打印依各宿主呈现。
- 查验项目运行器的文本输出桥接。QuickJS 访问自己的全局环境，探测未看到 document、localStorage、sessionStorage、XMLHttpRequest、fetch 或 require。Chrome 中只核对 Cookie API 属性存在，未读取 Cookie 内容。两份课内代码都不调用网络或计时器。 [运行器实现](../src/javascript-execution.ts) · [执行契约](Phase-05A-JavaScript隔离执行.md)
- Node 独立执行课件源码，QuickJS 执行真实探测和练习，参考实现 6/6，起始代码 1/6。失败用例指向仅有 process、空对象、同时存在、同名错误值和真实 QuickJS。用本地抛错函数验证 callable 分支，两项为 true，且未调用函数。 [练习检查](../tests/coding-challenge.test.ts)
- 规范模型参考 `The ECMAScript Language Specification` 的 Math、JSON、typeof，以及宿主定义能力条款。事实核验采用锁定的本地版本与仓库运行结果。模拟与真实执行各自保留标签，课程未引入新的宿主接口。

## 中文与教学复核

- 开场与首次提示引导分别记录返回值和类型。实验的起始帧、选项标签和源码未显示输出。答案只在作答反馈或展开解析时可见。实验的选择、下一步和运行至结束由学习者主动触发。
- 测评的第一题把 Math 与 document 的输出作为同一预测，第二题用新的 fetch 存在条件检验能否区分 API 与运行环境身份。独立文字实践要求解释为何传入回调能拆开纯计算与宿主操作，自动测试检查行为。
- 对照均保留同一份探测代码。说明文字先解释具体输出，再定义 ECMAScript、引擎、宿主和项目的隔离边界。第 18 课承担完整调用栈目标。

## Chrome 与记录验收

- 在 1440、390、320 px 检查完整作者课堂与 Studio。三个方案均从空输出开始，键盘单步推进与源码行同步，运行至结束显示六项结果，重置清空。检查三种宽度下下拉方案全名可读，页面无横向溢出。
- 对两个测评逐项核对八个选项及重做。验证文字实践和编程输入刷新后保留。编程提示与参考默认折叠，开合保留输入。三个视口中，起始代码 1/6、参考实现 6/6，编辑使旧成绩失效。同一作者会话的另一标签页恢复已同步源码。Studio 即时预览以及作者验证均执行成功。
- Neon development 的 v1 正文与评分键与本地组装结果一致，技术与中文教学各有一条通过记录。草稿处于待审核，生成任务、检索和发布记录均为 0。 [完整学习课堂](http://localhost:5208/workspace/classroom?draft=lesson-16&revision=1)
