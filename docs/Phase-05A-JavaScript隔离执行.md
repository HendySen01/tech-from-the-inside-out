# Phase 05A · JavaScript 隔离执行选型与验收

2026-12-07（澳门时间）。目标是在现有 Vue / TypeScript / Vite 代码实验室运行同步 JavaScript，启动和结束可控，兼容未来 Vercel 静态托管。

## 方案比较

| 方案                       | 权限与资源边界                                                                                                                          | 兼容性、体积与维护                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 普通 Web Worker            | 脱离主线程，无直接页面 DOM，宿主仍有网络和部分存储 API。可以终止 Worker，缺少应用可配置的解释器堆和栈配额。                             | 使用浏览器内置引擎，额外代码很小，省去引擎下载。仍需独立的权限边界。                                        |
| 带 sandbox 的 iframe       | 可用不透明源隔离父页面和同源存储，仍需 CSP 等控制网络与子资源。无法用 iframe 属性配置 JS 堆和栈，移除 iframe 的处理也受浏览器调度影响。 | 原生 DOM 示例更贴近网页开发。需维护隔离文档、CSP 和消息协议，宿主能力多于本阶段目标。                       |
| QuickJS WASM + 专用 Worker | 学习者脚本进入 QuickJS 独立全局环境。显式桥接有界文本输出，独立资源预算及外部 Worker 终止。                                             | 主应用按需启动 Worker，WASM 为同源静态资源。增加引擎资产与冷启动成本，需跟进 QuickJS 和编译封装的兼容更新。 |

采用固定版本 `quickjs-emscripten-core@0.32.0` 与 `@jitl/quickjs-wasmfile-release-sync@0.32.0`。同步发行包足以运行本阶段的例子，无需异步版或完整变体集合。Vite 直接产出单独的 Worker 与 WASM，前端实现不依赖 Vercel Functions 或第三方 CDN。两包及引擎的 MIT 声明随静态资源分发。 [QuickJS](https://bellard.org/quickjs/) · [封装与内存、中断接口](https://github.com/justjake/quickjs-emscripten#runtime) · [封装许可证](https://github.com/justjake/quickjs-emscripten/blob/main/LICENSE) · [Worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) · [iframe sandbox](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe) · [Vite Worker](https://vite.dev/guide/features.html#web-workers) · [分发许可证](../public/quickjs-LICENSE.txt)

## 执行契约和安全边界

- `startJavaScript(source, onOutput, onTruncated)` 返回终态 Promise 和 `stop()`。每次启动独立模块 Worker，初始化后只接收一次源码，创建新 QuickJS runtime 和 context。完成、异常、超时、停止、卸载均结束 Worker。
- 执行预算 2 秒，主线程在就绪后另设 2.25 秒看门狗，初始化上限 10 秒。QuickJS 堆上限 16 MiB，解释器栈上限 32 KiB。堆上限约束解释器分配，并非浏览器进程总内存。WASM 仍依赖浏览器和解释器正确实现隔离。后台标签中的宿主计时器可能被浏览器节流。
- 源码上限 16,384 个 UTF-16 代码单元。每次最多传回 100 条输出，每条最多 512 个代码单元，随后显示省略提示。字符串以 Vue 文本显示。对象使用简化 JSON，循环引用等无法序列化的输入使用 `[Object]`。自定义 getter 和 `toJSON` 在来宾预算内执行。
- 支持严格模式的同步 ECMAScript 脚本，包括对象、数组、函数、闭包、类和基本标准内建对象。安装的宿主接口只有 `console.log`、`console.warn`、`console.error`。静态导入、模块装载、宿主计时器和 Promise 作业队列没有接入。浏览器 DOM、Cookie、主应用存储、网络、消息、Node 接口、数据库与密钥均无注入。
- 真实模式首次复制当前实验室编辑内容，后续与模拟草稿分开。真实执行的源码和输出只保留在当前页面，运行器不会写入学习同步。切换回模拟可继续走原有预设、过程与记录协议。正式课件继续使用已校验的受控组件。

[运行器入口](../src/javascript-runner.ts) · [Worker](../src/javascript-runner.worker.ts) · [实验室](../src/preview/PlaygroundPage.vue)

## 验收方法与入口

[真实执行本地预览](http://localhost:5203/preview/playground)。从「模式」选择「真实执行」，执行当前示例，或粘贴第 15 课实践参考代码。受控模式仍可逐步观察原预设。

- Module 1 共享对象示例打印 `2 2`。Module 2 第 15 课的独立参考程序通过全部断言并打印「通过」。日志级别、语法错误、运行时异常、递归栈溢出、内存耗尽、无限循环超时和主动终止均实测。无限循环执行期间，页面仍能调度动画帧，终止后可立即再次运行。
- 140 次输出仅显示 100 条，600 字符内容截为 512。控制台的标签样式输出按纯文本渲染。连续两次运行核对全局变量和数组原型的变化不继承。测试检查 DOM、Cookie 接口、存储、网络、消息和 Node 接口均无注入，并核对动态导入未发出请求。
- Chrome 登录 Neon development 作者账户，按课程与版本读取学习同步快照，并打开正式课堂、作者课堂和 Studio。全量回归另覆盖两套课件、认证、学习同步和 Studio。真实模型、Search、Fetch API 调用均为 0。
- 本地生产构建中 Worker 为 53.51 kB，WASM 为 503.13 kB（gzip 235.94 kB）。普通加载路径不会启动 Worker 或加载 WASM。Vite 开发模式也用真实 Chrome 执行默认程序。

Chrome 158.0.8127.108 在 1440、390、320 px 的本机首次点按到完成分别为 91、99、91 ms，包含 Worker 初始化、WASM 装载、操作和界面更新。再次运行第 15 课实践分别为 283、92、91 ms。无限循环从点按到显示超时分别为 2,342、2,352、2,327 ms，包含初始化和界面开销。移动数据来自桌面 Chrome 的移动视口和触控仿真。

### Phase 05B 后续协议

本报告保留 Phase 05A 选型与验收记录。编程练习在同一 Worker 增加声明式测试模式，每个用例有独立 QuickJS 环境。 [当前架构与预算](架构设计.md#phase-05b--编程练习与自动测试)
