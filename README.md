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

### 使用 Course Studio

`npm run dev` 启动同一个 Vue 应用和同源 API。学习工作区在 `/workspace/overview`，作者工作台在 `/studio`。注册账户默认拥有学习权限。迁移完成后，在本机终端明确指定已注册的邮箱来授予作者权限。

```powershell
npm run studio:admin -- grant --email author@example.test
npm run studio:admin -- revoke --email author@example.test
```

授予后刷新已登录页面，侧栏顶部即可进入 Course Studio。要用真实 DeepSeek，在本机忽略的 `.env.course-generation.local` 写入 `DEEPSEEK_API_KEY`，再运行 `npm run dev`。启动后打开 `/studio`，从 56 节正式课中选择目标课，检查参考资料和生成参数，点击「生成教学规划」。随后逐项生成正文、实验和测评，完成测评后自动组装。失败时回到同一检查点补跑缺失模块。刷新保留生成记录、课节和浏览器常用配置。

默认规划用 Flash，正文、实验和测评用 V4 Pro，均关闭思考。生成以流式传输，单次任务默认 300 秒，自动重试 0 次，联网默认按需。作者可以修改各阶段模型、思考和输出预算，然后保存常用配置。作者点击生成或显式使用资料检索、刷新时才发送相应的真实请求。

测试课程在侧栏「开发测试」内使用 Mock，可验收发布和回滚。正式草稿的技术审核、中文教学审核和版本状态在 Studio 查看。

通过本机命令显式导入旧档案。先确认选择的目录、已授权账户和 development 环境。

```powershell
npm run studio:admin -- import --email author@example.test --root .cache/course-generation
```

导入会核对草稿版本、任务 ID、模块检查点和原始响应。同一档案可重复执行。同标识异内容时整个事务退出，已有数据和本机文件保留，导入草稿仍需提交教学审核。旧本机 CLI 的校验与预览命令继续可用。

```powershell
npm run check
npm run preview
```

### 连接 Neon development

在 Neon Console 打开 `tech-from-the-inside-out` 项目的 `development` 分支。在仓库根目录创建本机忽略文件 `.env.local`，以 [.env.example](.env.example) 为模板填写以下服务端变量。

- `DATABASE_URL` 使用同一分支、同一数据库的池化连接。
- `DATABASE_URL_DIRECT` 使用关闭连接池的直连地址。
- `NEON_DEVELOPMENT_BRANCH_ID` 从该分支详情复制以 `br-` 开头的 ID，独立于连接字符串核实。
- `BETTER_AUTH_SECRET` 填入至少 32 个字符的独立随机密钥，只保存在服务端。
- `BETTER_AUTH_URL` 填入学习网站实际使用的 origin，例如 `http://localhost:5173`。保持学习网站主机名与端口一致。浏览器对 `localhost` 和 `127.0.0.1` 分别保存登录 Cookie，改用另一个主机名后需要在对应 origin 重新登录。调整端口时用 `npm run dev -- --port <端口>`，并同步更新 `BETTER_AUTH_URL`。

```powershell
npm.cmd run db:status
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

`db:status` 先检查实际分支与迁移日志。`db:seed` 可为已有 JavaScript v1 目录补齐新增课节。更新环境变量后重启本地服务。打开 `/api/courses` 可查看已发布的课程目录。首页会读取该目录，连接不可用时仍可使用内置样课。迁移生成使用 `npm.cmd run db:generate -- --name=变更名`，提交前检查生成的 SQL。

访客可访问 `/preview/*`，访客记录保存在本机。从「个人工作区」进入登录，或直接打开 `/register` 创建 development 账户。个人工作区将完成状态、答题和草稿按账户同步到 Neon。已有账户可选择「导入本机旧记录」，离线编辑可在原标签页重试或在新标签页恢复本机草稿。认证模型变更先用 `npm.cmd run auth:generate` 从 Better Auth 生成，再生成 Drizzle 迁移。

## 目录与文档

| 位置                                                                | 用途                                   |
| ------------------------------------------------------------------- | -------------------------------------- |
| `src/`                                                              | Vue 入口、根组件与 `styles/` 设计变量  |
| `api/` · `server/` · `shared/`                                      | HTTP 入口、数据库逻辑和公开课程协议    |
| `drizzle/` · `scripts/database.ts`                                  | 迁移记录、分支检查和种子命令           |
| `tests/`                                                            | 通过真实前端入口运行的 Vitest 冒烟测试 |
| [AGENTS.md](AGENTS.md)                                              | 项目规则、操作边界和交接流程           |
| [计划书](docs/计划书.md) · [进度](docs/进度.md)                     | 阶段目标与实测开发状态                 |
| [架构设计](docs/架构设计.md)                                        | 前后端职责、数据和部署边界             |
| [课程制作规范](docs/课程制作规范.md) · [设计规范](docs/设计规范.md) | 课程制作标准与方案 A                   |
| [学习记录](docs/学习记录.md) · [开源资源](docs/开源资源.md)         | 个人学习证据与候选资源审查             |
