# 第 16 课 · CAS 符合性审查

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
