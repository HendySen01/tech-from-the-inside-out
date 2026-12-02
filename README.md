# Tech from the Inside Out

**Understand. Experiment. Build.**

通过原理讲解、技术图解、交互实验、真实代码和即时反馈建立技术心智模型。项目从 JavaScript 开始，用学习平台的开发过程实践软件工程和 AI 应用开发。

## 本地使用

需要 Node.js 24 和 npm 11。在项目根目录运行：

```powershell
npm.cmd ci
npm.cmd run dev
```

在浏览器打开终端显示的本地地址，默认是 `http://localhost:5173/`。学习首页、学习路线、交互课堂和代码实验室分别位于 `/preview/overview`、`/preview/paths`、`/preview/classroom`、`/preview/playground`。JavaScript Module 1 从 `/preview/classroom#value-types` 开始，共八节正课与两节可选预习。实验室按十三个教学预设播放受控模拟，编辑区用于记录 JavaScript 草稿。完整规划见 [JavaScript 课程总纲](docs/课程/JavaScript-from-the-Inside-Out.md)。

macOS、Linux 或 Windows Command Prompt 可将 `npm.cmd` 写成 `npm`。

### 启动 Course Studio

在 VS Code 的 PowerShell 终端运行 `npm.cmd run dev:all`，可同时启动学习网站和离线 Course Studio。默认学习网站为 `http://localhost:5173/`，Studio 为 `http://127.0.0.1:4282/`。如果学习网站已由 `npm.cmd run dev` 启动，在第二个终端运行 `npm.cmd run studio` 即可。两种方式均从终端复制完整的「作者访问链接」到浏览器，进入后选择第 09 课，点击「整课生成」或「模块化生成」。

Studio 需要独立的本机作者会话。学习账户登录不会授予作者权限。完整作者链接仅供当前本机进程使用，每次重启生成新链接。请使用终端提供的链接，不要在聊天、截图或共享日志中转发。Studio 默认使用 Mock。`Ctrl+C` 停止当前终端启动的服务。

```powershell
npm.cmd run check    # 格式、静态检查、类型、基础测试、生产构建
npm.cmd run preview  # 在本地预览已生成的 dist/
```

### 连接 Neon development

在 Neon Console 打开 `tech-from-the-inside-out` 项目的 `development` 分支。在仓库根目录创建本机忽略文件 `.env.local`，以 [.env.example](.env.example) 为模板填写以下服务端变量。

- `DATABASE_URL` 使用同一分支、同一数据库的池化连接。
- `DATABASE_URL_DIRECT` 使用关闭连接池的直连地址。
- `NEON_DEVELOPMENT_BRANCH_ID` 从该分支详情复制以 `br-` 开头的 ID，独立于连接字符串核实。
- `BETTER_AUTH_SECRET` 填入至少 32 个字符的独立随机密钥，只保存在服务端。
- `BETTER_AUTH_URL` 填入学习网站实际使用的 origin，例如 `http://localhost:5173`。保持学习网站主机名与端口一致。浏览器对 `localhost` 和 `127.0.0.1` 分别保存登录 Cookie，改用另一个主机名后需要在对应 origin 重新登录。统一启动可用 `--learning-host` 和 `--learning-port` 调整学习网站地址，用 `--port` 调整 Studio 端口。

```powershell
npm.cmd run db:status
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

`db:status` 先检查实际分支与迁移日志。`db:seed` 可为已有 JavaScript v1 目录补齐新增课节。更新环境变量后重启本地服务。打开 `/api/courses` 可查看已发布的课程目录。首页会读取该目录，连接不可用时仍可使用内置样课。迁移生成使用 `npm.cmd run db:generate -- --name=变更名`，提交前检查生成的 SQL。

访客可访问 `/preview/*`，访客记录保存在本机。从「个人工作区」进入登录，或直接打开 `/register` 创建 development 账户。个人工作区将完成状态、答题和草稿按账户同步到 Neon。已有账户可选择「导入本机旧记录」，离线编辑可在原标签页重试或在新标签页恢复本机草稿。认证模型变更先用 `npm.cmd run auth:generate` 从 Better Auth 生成，再生成 Drizzle 迁移。

## 目录与文档

| 位置                                                        | 用途                                   |
| ----------------------------------------------------------- | -------------------------------------- |
| `src/`                                                      | Vue 入口、根组件与 `styles/` 设计变量  |
| `api/` · `server/` · `shared/`                              | HTTP 入口、数据库逻辑和公开课程协议    |
| `drizzle/` · `scripts/database.ts`                          | 迁移记录、分支检查和种子命令           |
| `tests/`                                                    | 通过真实前端入口运行的 Vitest 冒烟测试 |
| [AGENTS.md](AGENTS.md)                                      | 项目规则、操作边界和交接流程           |
| [计划书](docs/计划书.md) · [进度](docs/进度.md)             | 阶段目标与实测开发状态                 |
| [架构设计](docs/架构设计.md)                                | 前后端职责、数据和部署边界             |
| [教学协议](docs/教学协议.md) · [设计规范](docs/设计规范.md) | 课程结构与方案 A                       |
| [学习记录](docs/学习记录.md) · [开源资源](docs/开源资源.md) | 个人学习证据与候选资源审查             |
