# AI 课程生成协议

## 使用本地入口

Node.js 24 下默认使用 Mock。固定夹具取材于已验证的词法作用域预设，只用于第 11 课的工作流验收。

```powershell
npm run course -- generate javascript 11
npm run course -- validate javascript scope --revision 1
npm run course -- preview javascript scope --revision 1
npm run course -- generate javascript 11 --block draft-js-11-b2 --revision 1
npm run course -- validate javascript 11 --revision 2
npm run course -- preview javascript 09 --revision 1 --example function-call
npm run course -- preview javascript 09 --revision 1 --example inventory
```

打开预览命令打印的本机地址。预览固定在启动时选中的版本，可以操作受控实验、选择题、解析和练习。再次生成同一课时会重用最新的结构合格草稿。单块生成必须显式指定最新版本和内容块 ID，成功后创建新版本。可以按旧版本预览或校验。默认路径为 `.cache/course-generation/javascript/<课次>/r00001.json`，任务状态追加到同一根目录的 `jobs/<任务ID>.jsonl`。文件已被 Git 忽略。

`--new-revision` 显式发起新的整课生成。旧草稿保留供对照，整课 Prompt 仅使用课程协议和已选参考资料。`--require-configured-lab` 在整课 Prompt 中要求模型按目标自行编写可调输入的实验，人工验收核对实验是否受输入驱动并符合教学目标。两项均适用于整课任务。

两个 `--example` 选项从现有第 09 课离线校订第 1 版读取课件，在预览内存中替换实验环节。`function-call` 提供本课交互实验，`inventory` 对照同一运行器在库存对象上的表现。两项预览均保留原草稿和 `invalid-output` 任务记录。

## Prompt 与结构化输出

[Prompt 组装](../server/course-generation/protocol.ts) 将指令与数据分为两条消息。上下文包含 56 课的目录和先修图、目标课节在总纲中的完整相关行、Phase 04A.2 教学协议、Module 1 已验收的变量与绑定课、[能力目录](教学组件能力目录.md)、按模块选择的官方技术资料及从运行时 Schema 生成的 JSON Schema。替换内容块时带上当前完整课节、原环节及目标 ID，现有私有评分键留在本地。材料来源限签入仓库的公开内容，身份配置和学习记录留在学习工作区。

Prompt 版本为 `javascript-lesson-v3`。第 09 课使用 Module 1 的第 02 课样例及其直接先修第 08 课。完整模型输出示例来自 [第 11 课六环节 JSON](../shared/teaching/examples/scope-generation.json)，由 Mock 和协议测试共同消费。声明式组件的完整 JSON 与生成 Schema 一起注入。版本与上下文 SHA-256 记录在任务回执中。

以下为单块输出示例。完整课节返回 `objectives`、`priorKnowledge`、`durationMinutes` 和 `items`，按 Understand、Predict、Experiment、Explain、Build、Review 排列。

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

- JSON 语法失败记为 `json-error`。Schema 失败记为 `schema-error`。Schema 直接约束环节与组件组合、题块必填 `correctOption`、练习与题块必填 `objectiveIndices`，以及声明式组件的字段和配置。
- 教学规则失败记为 `rules-error`，包括环节缺失或乱序、评分键找不到有效选项、总纲目标不一致、非法预设或不可预览链接。链接可选当前课和有可预览正文的已开放课或预习课，路线中未开放条目只能用正文文字提及。
- 练习和题目以从 0 起算的 `objectiveIndices` 指向已声明目标。整课所有可作答块应覆盖全部目标，一个块可覆盖多个目标。覆盖由结构化映射检查，题量由目标决定。审核者仍须确认题目要求确实衡量该目标，确认开场保留预测悬念，且评分键、解析和实际结果一致。
- 拒绝常见活动标记、脚本注入模式及危险执行指令。受控 Vue 组件只插值显示文本。实验回放固定预设，生成代码始终当作文本处理。文本检查用于防误入，无法凭静态规则证明任意代码安全或正确。
- 教学审核需追溯规范和资料，独立推导代码输出及错误路径，交叉核对每个选项、正确键、反馈和实验最后一帧。使用独立的已审查样例作为预期，浏览器确认中文节奏、窄屏、键盘和实验行为。结构合格与教学审核分别留证。发现错误时替换局部并复审相关题目和解释。
- 未来 Course Studio 会保留作者、审核人、出处、审核结论与差异。发布以经过审核的课程版本为单位。旧发布版本及评分规则可追溯，回滚切换公开版本指针，已记录成绩继续由原版本解释。生成任务无法取得发布权限。

## DeepSeek 配置与首次试跑

DeepSeek 调用继续使用 `deepseek-flash`。`DEEPSEEK_OUTPUT_MODE` 默认 `chat-json`，发送非流式 `POST /chat/completions`，显式关闭思考并选择 `response_format.type: json_object`。引擎独立检查响应结束原因、是否空白、JSON、Schema 和业务规则。 [模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) · [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode/)

`responses-json-schema` 为显式选择，发送 `POST /responses` 及 `text.format.type: json_schema`，使用 `reasoning.effort: none`，从 assistant 的 `output_text` 内容段按顺序取得正文。DeepSeek 文档给出了请求形状，完整关键字矩阵仍待供应商验证。客户端从本地 Schema 投影基本字段、必填、联合和枚举，元组位置、模式、边界与跨字段关系继续由本地校验负责。Mock 验证了整课与单块请求、计量、截断和拒绝工具返回。失败按原模式留档。 [Responses API](https://api-docs.deepseek.com/api/create-response/)

Function Calling Strict Mode 使用 Beta 工具接口，要求闭合对象的每个属性都必填，且官方明确不支持字符串长度和数组项数约束。当前课件包含可选字段、定长元组等结构，直接传现有 Zod 导出的 Schema 无法保持兼容。本阶段采用 Responses 的可选适配和保留的 Chat JSON；未接入 Beta 工具调用。 [Function Calling Strict Mode](https://api-docs.deepseek.com/guides/tool_calls/#strict-mode-beta)

在本项目的 `.env.course-generation.local` 或当前服务端进程设置必需的 `DEEPSEEK_API_KEY`。可选项见 [.env.example](../.env.example)。配置只在显式付费调用时读取，项目浏览器环境前缀已关闭。真实调用须获得单独授权并显式传入 `--provider deepseek --allow-paid`。

首次真实请求选择 JavaScript 第 09 课，使用 `DEEPSEEK_MODEL=deepseek-flash`、`COURSE_GENERATION_RETRIES=0`、`COURSE_GENERATION_MAX_OUTPUT_TOKENS=6000`、`COURSE_GENERATION_TIMEOUT_MS=90000`。实测提示为 58,177 字节。用量、费用和预览见 [开发进度](进度.md)。第 09 课提供手工推演并记录实验缺口。首次请求超时或不合格时记录原因，由用户决定是否再试。

可读取的 DeepSeek 原始 `message.content` 按次保存为 `.cache/course-generation/jobs/<任务ID>.attempt-<次数>.raw.txt`，包含返回的空白或截断文本。对应 JSONL 保存请求设置、响应模型、结束原因、耗时和用量，并区分内容 JSON、Schema 与业务规则错误。原始输出和任务结论供离线复核。需要校订时另存独立草稿，使用 `origin: edited` 标记，预览显示「离线校订 · 待教学审核」。JSON 模式返回 `stop` 后仍需本地解析和逐项校验。 [模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode/)

Responses 的 `output_text` 同样逐次原样留档。HTTP 拒绝响应体在响应大小上限内脱敏保存为同一任务的 `.error.txt`。Phase 04B.1R 使用 `--new-revision --require-configured-lab`，以 9,000 输出 Token、120 秒超时和零次重试测试第 09 课。供应商返回 HTTP 200 和 `completed`，课件仍在 JSON 解析阶段失败。本地校验与浏览器验收见 [开发进度](进度.md)。

正常运行限制为 100,000 字节提示、最多 96,000 字节课件输出、项目本地单任务并发，最多 1 次默认重试且可配为 0 到 2 次。重试仅用于空白、限流、网络、超时与临时上游故障。记录请求次数、逐次状态和用量，估算使用峰值美元价，未拿到用量时成本为未知。Ctrl+C 可取消请求。若强制终止后遗留 `generation.lock`，确认文件内 PID 的任务已结束，再移除这一个本地锁文件。
