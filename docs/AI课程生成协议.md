# AI 课程生成协议

## 使用本地入口

Node.js 24 下默认使用 Mock。固定夹具取材于已验证的词法作用域预设，只用于第 11 课的工作流验收。

```powershell
npm run course -- generate javascript 11
npm run course -- validate javascript scope --revision 1
npm run course -- preview javascript scope --revision 1
npm run course -- generate javascript 11 --block draft-js-11-b2 --revision 1
npm run course -- validate javascript 11 --revision 2
```

打开预览命令打印的本机地址。预览固定在启动时选中的版本，可以操作受控实验、选择题、解析和练习。再次生成同一课时会重用最新的结构合格草稿。单块生成必须显式指定最新版本和内容块 ID，成功后创建新版本。可以按旧版本预览或校验。默认路径为 `.cache/course-generation/javascript/<课次>/r00001.json`，任务状态追加到同一根目录的 `jobs/<任务ID>.jsonl`。文件已被 Git 忽略。

## Prompt 与结构化输出

[Prompt 组装](../server/course-generation/protocol.ts) 将指令与数据分为两条消息。上下文包含 56 课的目录和先修图、目标课节在总纲中的完整相关行、Phase 04A.2 教学协议、Module 1 已验收的变量与绑定课、[能力目录](教学组件能力目录.md)、按模块选择的官方技术资料及从运行时 Schema 生成的 JSON Schema。替换内容块时带上当前完整课节、原环节及目标 ID，现有私有评分键留在本地。材料来源限签入仓库的公开内容，身份配置和学习记录留在学习工作区。

Prompt 版本为 `javascript-lesson-v2`。第 09 课使用 Module 1 的第 02 课样例及其直接先修第 08 课。修改指令、输出协议或能力约束时更新版本。大纲、参考课和文档变化也会反映在实际消息的 SHA-256 摘要中。

以下为单块输出示例。完整课节返回 `objectives`、`priorKnowledge`、`durationMinutes` 和 `items`，并覆盖六个环节。

```json
{
  "schemaVersion": 1,
  "capabilityGaps": [],
  "item": {
    "stage": "understand",
    "block": {
      "type": "explanation",
      "id": "opening",
      "paragraphs": [
        [{ "kind": "text", "text": "先从表达式所在的块找这个名字。" }]
      ]
    }
  }
}
```

保存后由程序分配 `draft-js-11-b1` 等内容块 ID。单块再生成保留位置、块类型、环节和块 ID。替换的交互活动取得新 ID，例如第二版预测题的 `draft-js-11-b2-r2-q`。原版活动和评分随原版草稿保留。选项 ID 由程序按顺序分配。评分键在私有本地草稿的 `grading` 字段保存，例如 `{"draft-js-11-b2-r2-q":"option-2"}`。浏览器只接收课件和必要的预览元数据，反馈接口返回作答是否正确。草稿始终标记 `status: draft` 及 `review: pending`。一份完整示例可用默认 Mock 命令生成。

## 结构校验与人工审核

- 严格检查版本、未知字段、教学环节完整性和顺序、块与活动标识、总纲目标和先修身份、已存在的链接及允许的预设和帧。评分键必须逐题匹配有效选项，非题目块禁止提供评分键。
- 拒绝常见活动标记、脚本注入模式及危险执行指令。受控 Vue 组件只插值显示文本。实验回放固定预设，生成代码始终当作文本处理。文本检查用于防误入，无法凭静态规则证明任意代码安全或正确。
- 教学审核需追溯规范和资料，独立推导代码输出及错误路径，交叉核对每个选项、正确键、反馈和实验最后一帧。使用独立的已审查样例作为预期，浏览器确认中文节奏、窄屏、键盘和实验行为。结构合格与教学审核分别留证。发现错误时替换局部并复审相关题目和解释。
- 未来 Course Studio 会保留作者、审核人、出处、审核结论与差异。发布以经过审核的课程版本为单位。旧发布版本及评分规则可追溯，回滚切换公开版本指针，已记录成绩继续由原版本解释。生成任务无法取得发布权限。

## DeepSeek 配置与首次试跑

DeepSeek 官方当前推荐的 API ID 是 `deepseek-flash`，对应 DeepSeek-V4.1-Flash-1017。适配器使用非流式 `POST /chat/completions`、非思考模式及 `response_format: { "type": "json_object" }`。JSON 模式负责 JSON 格式，引擎独立检查 Schema、空白输出、截断和结束原因。官方表列出 100 万上下文和最多 384K 输出，当前 CLI 请求限制更小。另有 Responses API 的 JSON Schema 模式，本阶段采用已验证请求形状的 Chat JSON 模式。 [模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) · [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode/) · [Responses API](https://api-docs.deepseek.com/api/create-response/)

在本项目的 `.env.course-generation.local` 或当前服务端进程设置必需的 `DEEPSEEK_API_KEY`。可选项见 [.env.example](../.env.example)。配置只在显式付费调用时读取，项目浏览器环境前缀已关闭。真实调用须获得单独授权并显式传入 `--provider deepseek --allow-paid`。

首次真实请求选择 JavaScript 第 09 课，使用 `DEEPSEEK_MODEL=deepseek-flash`、`COURSE_GENERATION_RETRIES=0`、`COURSE_GENERATION_MAX_OUTPUT_TOKENS=6000`、`COURSE_GENERATION_TIMEOUT_MS=90000`。实测提示为 58,177 字节。用量、费用和预览见 [开发进度](进度.md)。第 09 课提供手工推演并记录实验缺口。首次请求超时或不合格时记录原因，由用户决定是否再试。

可读取的 DeepSeek 原始 `message.content` 按次保存为 `.cache/course-generation/jobs/<任务ID>.attempt-<次数>.raw.txt`，包含返回的空白或截断文本。对应 JSONL 保存请求设置、响应模型、结束原因、耗时和用量，并区分内容 JSON、Schema 与业务规则错误。原始输出和任务结论供离线复核。需要校订时另存独立草稿，使用 `origin: edited` 标记，预览显示「离线校订 · 待教学审核」。JSON 模式返回 `stop` 后仍需本地解析和逐项校验。 [模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode/)

正常运行限制为 100,000 字节提示、最多 96,000 字节课件输出、项目本地单任务并发，最多 1 次默认重试且可配为 0 到 2 次。重试仅用于空白、限流、网络、超时与临时上游故障。记录请求次数、逐次状态和用量，估算使用峰值美元价，未拿到用量时成本为未知。Ctrl+C 可取消请求。若强制终止后遗留 `generation.lock`，确认文件内 PID 的任务已结束，再移除这一个本地锁文件。
