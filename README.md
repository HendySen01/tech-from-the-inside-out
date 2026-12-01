# Tech from the Inside Out

**Understand. Experiment. Build.**

通过原理讲解、技术图解、交互实验、真实代码和即时反馈建立技术心智模型。项目从 JavaScript 开始，用学习平台的开发过程实践软件工程和 AI 应用开发。

## 本地使用

需要 Node.js 24 和 npm 11。在项目根目录运行：

```powershell
npm.cmd ci
npm.cmd run dev
```

在浏览器打开终端显示的本地地址，默认是 `http://localhost:5173/`。Phase 01A 的学习首页、学习路线、交互课堂和代码实验室分别位于 `/preview/overview`、`/preview/paths`、`/preview/classroom`、`/preview/playground`。课程进度保存在当前浏览器。实验室按三个教学预设播放受控模拟，编辑区用于记录 JavaScript 草稿。

macOS、Linux 或 Windows Command Prompt 可将 `npm.cmd` 写成 `npm`。

```powershell
npm.cmd run check    # 格式、静态检查、类型、基础测试、生产构建
npm.cmd run preview  # 在本地预览已生成的 dist/
```

## 目录与文档

| 位置                                                        | 用途                                   |
| ----------------------------------------------------------- | -------------------------------------- |
| `src/`                                                      | Vue 入口、根组件与 `styles/` 设计变量  |
| `tests/`                                                    | 通过真实前端入口运行的 Vitest 冒烟测试 |
| [AGENTS.md](AGENTS.md)                                      | 项目规则、操作边界和交接流程           |
| [计划书](docs/计划书.md) · [进度](docs/进度.md)             | 阶段目标与实测开发状态                 |
| [架构设计](docs/架构设计.md)                                | 前后端职责、数据和部署边界             |
| [教学协议](docs/教学协议.md) · [设计规范](docs/设计规范.md) | 课程结构与方案 A                       |
| [学习记录](docs/学习记录.md) · [开源资源](docs/开源资源.md) | 个人学习证据与候选资源审查             |
