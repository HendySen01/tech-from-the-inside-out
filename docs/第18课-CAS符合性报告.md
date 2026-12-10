# 第 18 课 · 函数调用栈

2026-12-10（澳门时间），Codex 按 CAS v1.0 制作作者稿。修订 2 根据 Chrome 界面实操补全 Snippets 的命名、编辑保存和命令菜单入口。正式课节 ID 为 `call-stack`，沿用既有预习身份。目标为「追踪入栈、暂停点、返回及恢复」，直接先修是第 09、17 课。第 09 课已练习实参、形参、打印与返回，第 17 课已用环境记录追踪查找起点，第 11 课的定义位置与遮蔽用作复习。 [正式总纲](课程/JavaScript-from-the-Inside-Out.md) · [作者稿](../content/author/lesson-18.json)

## 目标与学习证据

| 目标                     | 学习者产出                                                                   | 核验                                             |
| ------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------ |
| 追踪入栈、暂停、返回恢复 | 先预测走过的源码行和打印，再用单步标出栈顶、两个等待点与同一行上剩余的求值   | 逐帧复核，独立手绘两个栈，选择题辨析四种恢复过程 |
| 区分调用与词法查找       | 画出两次暂停时的活动栈，指出 `charge` 读取的 `fee`，解释同名绑定分别归属哪里 | 独立练习、真实输出、Scope 操作及阅读题           |
| 读同步错误栈             | 从 `RangeError` 找到检查点、转交点和传入负数的一行                           | 实际 Chrome 调试、同步错误栈三处定位与阅读题     |

## 技术审核

- 普通同步调用建立新的执行上下文并暂停调用者。返回时被调用的上下文退出，调用表达式取得值，调用者继续原求值。`total` 示例用加法解释第 5 行为何重访，脚本用首个实参尚未求值完成解释第 7 行的重访。`return` 交回值，`console.log` 负责打印。规范描述抽象上下文，DevTools 显示可调试帧，物理布局需要引擎证据。 [执行上下文](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-execution-contexts) · [普通函数调用](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ecmascript-function-objects-call-thisargument-argumentslist)
- 复用 `shared/execution-examples.ts` 的受控快照，以及原有 `SimulationDiagram`、预测、说明、折叠解析、文本实践和代码实验室。当前源码行、活动帧、参数、输出和交接说明来自同一快照。嵌套时从栈顶依次显示 `double(3)`、`total(3)` 和脚本，回到第 5 行时 `double` 已退出。回看恢复所选时点，重置或刷新从脚本开始。预设固定展示 `total(3)`；改参通过代码实验室真实执行。图解范围从声明就绪到完成该次打印，省略宿主实现及脚本结束后的状态。 [固定轨迹](../shared/execution-examples.ts) · [回归测试](../tests/author-lessons.test.ts)
- Call Stack 用于核对活动调用和源码位置，Scope 用于核对选中帧及可见绑定。在独立例中，`charge` 从定义处的顶层环境读取 `fee = 2`，调用它的 `order` 使用本地 `fee = 100`。同步错误只追踪检查、转交和实参入口。 [Chrome 调试参考](https://developer.chrome.com/docs/devtools/javascript/reference) · [Snippets 操作](https://developer.chrome.com/docs/devtools/javascript/snippets/)

## 中文教学自检

- 开场先请学习者预测行号、函数和打印。第一次展示代码时，预测解析默认折叠，实验从只有脚本帧且无输出的快照开始。随单步观察引出执行上下文和调用栈，再用「尚未求值的表达式」解释恢复，用正在执行、等待返回及当前步骤说明定位。
- 独立练习保留起始代码和文本作答，参考推演原地展开。两个暂停点要求分别给出帧次序、参数和等待行，并追踪加法和外层调用。`order(0)` 检查迁移。四题十四项选项分别覆盖打印与返回、栈顶和恢复、词法查找及错误栈定位。
- 面试可用 `return label(charge(qty) + fee)` 解释先算参数，再调用 `label`，并画出 `charge` 已返回、`label` 刚入栈的快照。指出哪些运行证据来自 Call Stack、Scope 和 Console。

## 工程与浏览器证据

- `npm run check` 通过格式、Lint、类型检查、19 个测试文件共 141 项测试及生产构建。新增回归覆盖正式目标、先修、四题评分、预习轨迹逐帧同步、改参输出、独立作业和异常栈位置。
- Google Chrome 158.0.8127.108 打开 Neon development 的完整作者课堂与 Studio 预览。在 1440、390、320 px 三个精确视口分别通过实验目录、键盘焦点和 Enter、前进、回看、重置、再次运行及刷新后的起始状态。栈顶和等待状态有文字，执行行用 `aria-current` 标记，步骤与输出使用状态区。三种视口的页面宽度与滚动宽度相等。四题十四项反馈逐一核对，原地展开解析或参考保留作答，刷新后恢复实践草稿。
- Node.js 24.21.0 及作者工作区内真实 QuickJS 分别核对 `total(3)`、`total(0)`、`total(-2)`，最终输出 `7`、`1`、`-3`。`order(4)` 打印 `charge 4`、`label 114`、`receipt 1140`，`order(0)` 打印 `charge 0`、`label 102`、`receipt 1020`。
- Chrome 调试协议在第 2 行暂停时，从栈顶核对 `double` 第 2 行、`total` 第 5 行、匿名脚本第 7 行，两帧各自的 `n` 均为 3。Step out 使栈顶切换为 `total`，停在同一行的第 23 列，继续后打印 `7`。同步 `RangeError` 的三处源码位置为 `requireCount` 第 2 行、`previewCount` 第 6 行及脚本第 8 行。
- 实际 Chrome DevTools 界面通过 `Show Snippets` 打开 Sources → Snippets，命名、保存并运行示例。在界面设第 2 行断点，Call Stack 显示 `double → total → (anonymous)`，Scope 显示 `n = 3`。点击 Step out 后仅见 `total` 和匿名脚本，继续后 Console 打印 `7`。第二个 Snippet 的 Console 显示同步 `RangeError`。证据在 `.cache/browser/phase06c-snippet-evidence.json` 及 `phase06c-snippet-*.png`。
- 课堂读取真实课件和评分反馈。修订 2 的三视口证据保存在本机 `.cache/browser/phase06c-v2-evidence.json` 及 `phase06c-v2-nested-*.png`、`phase06c-v2-resumed-*.png`。浏览器验收拦截位置同步写入，真实学习记录写入和发布后访客导入继续沿用既有待验收项。 [作者课堂 v2](http://localhost:5211/workspace/classroom?draft=call-stack&revision=2) · [Studio v2](http://localhost:5211/studio?lesson=call-stack&tab=preview&revision=2)

## 作者修订与验收状态

- Neon development 已从仓库稿导入作者修订 2，读回正文、评分键及 Codex 的 `technical` 与 `teaching` 两条通过，状态为 `pending_review`。修订 1 正文、评分键、审核记录留档。其他课件、审核及学习记录摘要与写入前一致，本课的发布、生成及检索记录均为 0。
- 工程验收与中文教学作者自检已完成。ChatGPT 独立源码审核与 Dot 独立教学验收待进行，正式发布待授权。固定参数的模拟用于逐步观察，真实 QuickJS 用于核对改参输出。实践的栈图与恢复理由通过文字作答和参考推演核对。
