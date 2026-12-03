# AI 课程生成协议

## 使用本地入口

Node.js 24 下默认使用 Mock。固定夹具支持第 09 课函数调用与第 11 课词法作用域。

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

[Prompt 组装](../server/course-generation/protocol.ts) 将指令与数据分为两条消息。CLI 整课以兼容格式请求，使用 CAS 摘要、简明总纲、链接白名单、目标课节、按模块选择的技术资料、从运行时定义派生的 JSON Schema 及简短格式示例。单块替换使用原环节、目标、先备知识、所选块和相邻块。本地保留私有评分键、身份配置和学习记录。

Phase 04C.1 起 CLI Prompt 版本为 `javascript-lesson-v4`。第 11 课六环节 JSON 继续作为 Mock 夹具，CLI 只选当前环节和块类型匹配的少量格式示例。整课及实验块任务可带声明式组件配置示例。版本与上下文 SHA-256 记录在任务回执中。 [第 11 课夹具](../shared/teaching/examples/scope-generation.json)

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

保存后由程序分配 `draft-js-11-b1` 等内容块 ID。单块再生成保留位置、块类型、环节和块 ID。替换的交互活动取得新 ID，例如第二版预测题的 `draft-js-11-b2-r2-q`。原版活动和评分随原版草稿保留。选项 ID 由程序按顺序分配。评分键在私有本地草稿的 `grading` 字段保存，例如 `{"draft-js-11-b2-r2-q":"option-2"}`。浏览器只接收课件和必要的预览元数据，反馈接口返回作答是否正确。草稿保存时标记 `status: draft`，生成或编辑的内容默认待教学审核。一份完整示例可用默认 Mock 命令生成。

## 结构校验与人工审核

- JSON 语法失败记为 `json-error`。Schema 失败记为 `schema-error`。Schema 直接约束环节与组件组合、题块必填 `correctOption`、练习与题块必填 `objectiveIndices`，以及声明式组件的字段和配置。
- 教学规则失败记为 `rules-error`，包括环节缺失或乱序、评分键找不到有效选项、总纲目标不一致、非法预设或不可预览链接。链接可选当前课和有可预览正文的已开放课或预习课，路线中未开放条目只能用正文文字提及。
- 练习和题目以从 0 起算的 `objectiveIndices` 指向已声明目标。整课所有可作答块应覆盖全部目标，一个块可覆盖多个目标。覆盖由结构化映射检查，题量由目标决定。审核者仍须确认题目要求确实衡量该目标，确认开场保留预测悬念，且评分键、解析和实际结果一致。
- 拒绝常见活动标记、脚本注入模式及危险执行指令。受控 Vue 组件只插值显示文本。实验回放固定预设，生成代码始终当作文本处理。文本检查用于防误入，无法凭静态规则证明任意代码安全或正确。
- 教学审核需追溯规范和资料，独立推导代码输出及错误路径，交叉核对每个选项、正确键、反馈和实验最后一帧。使用独立的已审查样例作为预期，浏览器确认中文节奏、窄屏、键盘和实验行为。结构合格与教学审核分别留证。发现错误时替换局部并复审相关题目和解释。
- Course Studio 保存作者、审核人、生成回执和修订差异。发布以经过审核的课程版本为单位。旧发布版本及评分规则可追溯，回滚切换公开版本指针，已记录成绩继续由原版本解释。生成任务无法取得发布权限。

## DeepSeek 配置与首次试跑

DeepSeek 默认使用 `deepseek-flash`。`DEEPSEEK_OUTPUT_MODE` 默认 `chat-json`，发送非流式 `POST /chat/completions`，显式关闭思考并选择 `response_format.type: json_object`。引擎独立检查响应结束原因、是否空白、JSON、Schema 和业务规则。 [模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) · [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode/)

`responses-json-schema` 为显式选择，发送 `POST /responses` 及 `text.format.type: json_schema`，使用 `reasoning.effort: none`，从 assistant 的 `output_text` 内容段按顺序取得正文。DeepSeek 文档给出了请求形状，完整关键字矩阵仍待供应商验证。客户端从本地 Schema 投影基本字段、必填、联合和枚举，元组位置、模式、边界与跨字段关系继续由本地校验负责。Mock 验证了整课与单块请求、计量、截断和拒绝工具返回。失败按原模式留档。 [Responses API](https://api-docs.deepseek.com/api/create-response/)

Function Calling Strict Mode 使用 Beta 工具接口，要求闭合对象的每个属性都必填，且官方明确不支持字符串长度和数组项数约束。当前课件包含可选字段、定长元组等结构，直接传现有 Zod 导出的 Schema 无法保持兼容。本阶段采用 Responses 的可选适配和保留的 Chat JSON；未接入 Beta 工具调用。 [Function Calling Strict Mode](https://api-docs.deepseek.com/guides/tool_calls/#strict-mode-beta)

在本项目的 `.env.course-generation.local` 或当前服务端进程设置必需的 `DEEPSEEK_API_KEY`。可选项见 [.env.example](../.env.example)。配置只在显式付费调用时读取，项目浏览器环境前缀已关闭。真实调用须获得单独授权并显式传入 `--provider deepseek --allow-paid`。

首次真实请求选择 JavaScript 第 09 课，使用 `DEEPSEEK_MODEL=deepseek-flash`、`COURSE_GENERATION_RETRIES=0`、`COURSE_GENERATION_MAX_OUTPUT_TOKENS=6000`、`COURSE_GENERATION_TIMEOUT_MS=90000`。实测提示为 58,177 字节。用量、费用和预览见 [开发进度](进度.md)。第 09 课提供手工推演并记录实验缺口。首次请求超时或不合格时记录原因，由用户决定是否再试。

可读取的 DeepSeek 原始 `message.content` 按次保存为 `.cache/course-generation/jobs/<任务ID>.attempt-<次数>.raw.txt`，包含返回的空白或截断文本。对应 JSONL 保存请求设置、响应模型、结束原因、耗时和用量，并区分内容 JSON、Schema 与业务规则错误。原始输出和任务结论供离线复核。需要校订时另存独立草稿，使用 `origin: edited` 标记，预览显示「离线校订 · 待教学审核」。JSON 模式返回 `stop` 后仍需本地解析和逐项校验。 [模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode/)

Responses 的 `output_text` 同样逐次原样留档。HTTP 拒绝响应体在响应大小上限内脱敏保存为同一任务的 `.error.txt`。Phase 04B.1R 使用 `--new-revision --require-configured-lab`，以 9,000 输出 Token、120 秒超时和零次重试测试第 09 课。供应商返回 HTTP 200 和 `completed`，课件仍在 JSON 解析阶段失败。本地校验与浏览器验收见 [开发进度](进度.md)。

正常运行限制为 100,000 字节提示、最多 96,000 字节课件输出、项目本地单任务并发，默认零次重试，兼容 CLI 与 Mock 可配 0 到 2 次。重试仅用于空白、限流、网络、超时与临时上游故障。记录请求次数、逐次状态和用量，估算使用峰值美元价，未拿到用量时成本为未知。Ctrl+C 可取消请求。若强制终止后遗留 `generation.lock`，确认文件内 PID 的任务已结束，再移除这一个本地锁文件。

## Phase 04B.2 模块化生成

模块化生成由统一站点的 `/studio` 提供。第 09 课和专用测试课程支持整课及模块化，第 11 课保留整课夹具。工作台展示所选课节的修订、预览、差异、失败诊断和用量。既有 CLI 仍使用本机文件。

| 生成单元       | 输入重点                       | 输出及校验                                                                       |
| -------------- | ------------------------------ | -------------------------------------------------------------------------------- |
| 教学规划       | 总纲目标、误解和应用           | 贯穿场景、附加目标、先备知识和预计时长。首目标由程序填入                         |
| 正文与代码     | 场景、知识目标、参考资料       | 开场、代码、机制解释与总结，按环节限制块类型                                     |
| 图解与交互实验 | 场景、知识目标、声明式配置示例 | 图解和参数化实验。能力不足时须给出逐步手工推演及能力缺口                         |
| 题目与独立实践 | 场景、知识目标                 | 预测题、实践、理解题。模型给出正确选项索引，校验范围、选项唯一性及目标覆盖       |
| 组装与校验     | 已通过校验的全部模块           | 确定顺序、分配块和活动标识、映射私有评分键、复用同位置的未改活动，再运行整课校验 |

正文与实验可使用一个合并 Schema。课程语境使用同一份规划，独立请求不注入其他模块的完整输出。每次成功先持久化检查点，再进入下一任务。恢复时只请求缺失模块。显式重跑保留最后一次成功的模块，替代结果通过才更新检查点。规划实际变化会使其下游检查点失效。组装失败保留通过的模块和组装诊断。所有模型调用独立记录请求次数、用量、耗时和估算费用，确定性组装消耗 0 次请求。

单块编辑使用同一严格的替换协议，保存后即时更新预览。已审核的整版锁定。审核单块会保留该块在后续单块修订中的内容和审核标记，包含审核块的版本禁用重建整课。单块审核创建带锁标记的新修订。历史修订与原始失败归档继续可读。整版从草稿显式提交待审核。通过后锁定整版，后续修改从该版本派生草稿。

Phase 04B.2R 的 Studio 使用当时的本机验收开关试跑第 09 课。数据库连接核对 Neon development 身份。历史轮次按 Flash、Responses Schema、非思考和零重试执行。独立 CLI 的付费调用仍须单独授权并显式开启付费开关。 [DeepSeek 模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) · [Responses API](https://api-docs.deepseek.com/api/create-response/)

真实适配器在响应大小上限内同时保存原始输出和完整脱敏 HTTP 包络。包络保留状态、响应头和完整响应体文本。鉴权及敏感响应头的值会脱敏。没有收到 HTTP 响应时仅保留任务失败诊断。可在「生成记录」按次打开原文与包络。

### 历史失败复核

- 第一轮 Phase 04B.0R 的 Chat JSON 原文 12,641 字节，在 UTF-16 偏移 3495、列 3496 出错。第二轮 Responses Schema 原文 14,702 字节，在偏移 3122、列 3123 出错。两次都是 JSON 属性边界错误，回复后续仍有内容。两轮结束原因分别是 `stop` 和 `completed`。
- 对第二轮核对离线保存的未认证请求体、回执上下文哈希和当前投影，三个记录一致。请求使用 9,000 输出 Token、`text.format.type: json_schema`、`stream: false` 和 `reasoning.effort: none`。官方 API 记录了这几个字段，历史请求未发送 `strict`。投影保留必填键、类型、闭合对象、分支和枚举，省略本地边界和元组位置约束。第二次原文的语法错误先于任何 Schema 规则。
- Chat 从唯一 `message.content` 取得文本。Responses 只接受一个 assistant message，按原顺序无分隔拼接其中的 `output_text`，推理项不混入正文。离线用中文、反斜杠、引号和分段边界测试，原字符串可逐字符往返。两次历史归档没有外层 HTTP 包络或 Responses 分段边界，无法确定当时供应商侧约束是否实际生效，也无法独立定位历史分段问题。新 Responses 回执保存各正文段字节数。两份归档和两份独立离线校订保持原样。
- Phase 04B.2R 在整合后的 Studio 用 Flash、Responses Schema、关闭思考和零重试完成规划请求。正文响应回显 `json_schema`、状态 `completed`，其唯一 `output_text` 与留档原文一致，JSON 解析仍失败。在本次回复中 `strict` 回显为 `null`。阶段证据、原文散列和费用见 [开发进度](进度.md)。

### Phase 04B.2R 混合输出协议

- `javascript-modular-v2` 在独立 Responses 模块中给正文使用 `text.format.type: text`。受限 Markdown 依次使用 `# Understand`、`# Explain`、`# Review`。每节使用 `##` 普通文字标题。前两节用空行分段，允许行内反引号及位于该节末尾的一块 JavaScript 围栏。Review 用单行列表。解析器生成现有说明、代码、总结块，对错误行报告诊断，拒绝未知结构和安全校验不允许的内容。代码由渲染器作为文字显示。
- 实验使用单个声明式实验的精简 JSON Schema。测评用普通字符串、选项数组、从零开始的评分索引和目标索引。程序转换富文本，分配 ID，校验分支、关系及目标覆盖，按既定环节组装，并用 JSON 序列化保存版本。原文、脱敏包络、回执、通过校验的模块和组装修订分别保存。原文失败保留原诊断。
- 作者校订保留原规划或关联原始任务，并记录时间、修改明细和经同一协议校验的结果。包含作者校订的整稿带有作者编辑来源。内容修订继续沿用 Studio 的历史版本及明确审核流程。
- 本轮真实入口沿用已校订的原规划、逐个完成正文、实验、测评。在写入锁内核对检查点与任务，从实际预记的调用次数计算上限（四次），只有下一缺失模块可启动。显式重试同样消耗一次。每次自动重试固定为零。使用 Pro 或 Flash，Responses 的 `reasoning.effort` 可选 `none`、`low`、`high`、`max`。计量中的推理 Token 已计入总输出。费用记录为官方峰值美元估算。未返回用量的调用记为未知。 [思考模式](https://api-docs.deepseek.com/guides/thinking_mode/) · [Responses 计量](https://api-docs.deepseek.com/guides/responses_api/) · [DeepSeek 模型与价格](https://api-docs.deepseek.com/quick_start/pricing/)

## Phase 04B.3 审核与发布

- 草稿校验通过可预览并提交待审核。待审核版锁定编辑，作者可退回草稿或明确通过教学审核。
- 已审核版可执行发布，公开课件只读取当前发布快照。替换发布自动归档上一版。回滚恢复指定归档版，使用该版本原有的正文、活动 ID 和评分。
- 当前用专用测试课验收发布。第 09 课原始失败、离线校订和新草稿均保留在作者流程。通过结构校验或导入历史不会触发公开发布。
- `npm run studio:admin -- import --email <已授权账号> --root <旧档案目录>` 导入结构化草稿、任务末次完整回执及其全部尝试、原始响应、模块检查点。原 JSONL 和独立校订来源材料仍留在本机。重复导入相同数据跳过，同一标识内容不同时整个导入回滚。

## Phase 04B.5 · 生成引擎 V2

| 能力            | 2026-12-02 官方契约与工作台用法                                                                                                                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search 和 Fetch | 分别向 `/v1/tools/search` 和 `/v1/tools/fetch` 发 JSON POST，沿用服务端 Bearer Key。Search 传受控课程检索词、`count: 8`、`need_content: false`。Fetch 传规范化 URL，接收标题和 Markdown。HTTP 200 且结果非空按每次 ¥0.005 估算。无法确认供应商结果的断线保留未知费用。                                                 |
| 内置联网工具    | `deepseek_web_search` 和 `deepseek_read_url` 使用 Flash。Responses 对这两项只允许文本 `text.format`，不能同请求声明 Pro 的 `web_search`。Pro 的 `web_search` 属于另一契约，Flash 会忽略它。官方未提供 Pro 内置搜索与严格 Schema 的完整组合验证。课件保持工具检索与模型生成分开，Tutor 可在未来实现独立的文本研究模式。 |
| 生成模型        | Flash 当前为 V4.1 Flash，Pro 为 V4 Pro。两者支持 Responses SSE 和 `reasoning.effort` 的 `none/low/high/max`。规划默认 Flash，正文、实验和测评默认 Pro，均关闭思考。作者可分别调整模型和思考强度。                                                                                                                      |
| 生成格式        | 规划、实验与测评用 Responses `json_schema` 投影和本地 Zod。正文用受限 Markdown。供应商结束状态或格式回显无法替代本地校验。程序分配 ID、映射课节链接与评分、组装六环节。整课兼容路径仍在。                                                                                                                              |
| 流和计量        | SSE 依据事件解析并独立识别正文、推理和工具。仅终态 `completed/incomplete/failed` 的 `response.usage` 提供本项目计量，从 `input_tokens_details.cached_tokens` 得命中量，从 `output_tokens_details.reasoning_tokens` 得推理量。缺字段标为未知。按当前人民币高峰价估算，历史 USD 留存。                                   |

[搜索和抓取指南](https://api-docs.deepseek.com/zh-cn/guides/search/) · [Search 请求](https://api-docs.deepseek.com/zh-cn/api/search/) · [Fetch 请求](https://api-docs.deepseek.com/zh-cn/api/fetch/) · [内置联网](https://api-docs.deepseek.com/zh-cn/guides/web_tools/) · [Responses 兼容性](https://api-docs.deepseek.com/zh-cn/guides/responses_api/) · [思考模式](https://api-docs.deepseek.com/zh-cn/guides/thinking_mode/) · [模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)

### 缓存与时限

1. 资料缓存按 HTTPS URL、来源类别和正文 SHA-256 去重。同内容刷新时间，变化内容另存待审。稳定课节默认 90 天，工程和工具默认 7 天。按需复用课节关联与可复用的官方文档，同课节成功查询 24 小时内去重。关闭联网可使用所选已审核资料，强制刷新由作者显式触发。默认 1 次搜索、2 次抓取、3 份资料、3,000 字节资料上下文，硬上限分别为 2、4、4、6,000。
2. 稳定教学规则、组件约束和模块格式置于前缀。总纲、规划、动态参考资料置于末尾。保存固定前缀与运行上下文哈希，V2 Schema 只随结构化格式参数传输一次。DeepSeek 自动管理前缀落盘，命中需要完整匹配已落盘单元。 [上下文硬盘缓存](https://api-docs.deepseek.com/zh-cn/guides/kv_cache/)
3. 已通过的检查点在后续模块失败后可恢复。局部重跑验证通过才替换成功结果。存在下游成功模块时，改用不同规划需另建任务。原始错误、已有检查点、评审和作者另存的修订均保留。

连接到供应商响应头默认 25 秒，活跃 SSE 字节间隔默认 45 秒，Studio 模块任务默认总时限 300 秒，旧版真实验收使用零自动重试。正文增量和部分原文进入作者诊断，推理文字不进入工作台流与课件。流结束时要求供应商终态。缺终态、主动取消和时限结束均可能存在服务端用量，需要请求 ID 和供应商记录核对。浏览器通过同源 NDJSON 接收作者状态，取消按请求、作者和课节匹配，并触发上游信号。

### 第 10 课的实验与测评

- 第 10 课用同一个整数翻倍对照表达式体、显式返回的块体和正常执行到末尾的块体。Responses SSE 实验投影只索取标题、预测提示、整数范围和初值、三种形式的标签和排序。本地校验要求范围可试负数、零及正数，初值为范围内非零整数，形式和标签互不重复。
- [实验转换](../server/course-generation/arrow-return-lab.ts)按形式生成稳定 ID、节点关系、布局、源码行和受控求值步骤，再校验现有组件约束。改变实参会更新乘积，最后一步才写入控制台。正常执行到末尾的块体返回 `undefined`。记录模型原文、确定性转换产物、作者校订和教学审核各自的来源。
- 第 10 课测评索取四个具名对象 `prediction`、`practice`、`functionValue`、`chooseForm`。预测用 `code`，实践用 `starterCode`，两项只接受课件源码文本，拒绝孤立的资料 URL。转换后沿用已有题目、评分与目标覆盖校验。代码字段改名和 URL 规则通过离线验证。
- 流式请求把共用的教学节奏、组件和资料处理规则放在阶段格式之前。阶段专用指令紧随其后，资料摘录仍在动态数据末尾。稳定前缀是线上缓存的输入条件之一，实际用量继续以供应商回执为准。
- 本轮复用两份已审核资料和原检查点，实验校验后再生成测评。独立验证代码、评分选项和可调实验，再分别记录技术与中文教学审核。原始用量、来源与浏览器验收见[开发进度](进度.md)。

## Phase 04B.6 · 本地作者生成

正式课目录接入 JavaScript 总纲的 56 节课。作者经 Better Auth 会话进入本地 Studio，生成请求逐次核验作者角色和同源。开发测试入口使用 Mock，旧草稿、检查点和原始回执仍可回查。服务端从本机环境读取 DeepSeek Key。打开页面、保存配置、刷新或预览只读取或保存本机及 Studio 状态。

| 阶段           | 默认模型 | 输出          | 默认输出预算 |
| -------------- | -------- | ------------- | ------------ |
| 教学规划       | Flash    | JSON          | 2,000 Token  |
| 正文与代码     | V4 Pro   | 受限 Markdown | 4,000 Token  |
| 图解与实验     | V4 Pro   | 精简 JSON     | 4,000 Token  |
| 测评与独立实践 | V4 Pro   | 精简 JSON     | 4,000 Token  |

默认思考关闭，开启 SSE，每次任务总时限 300 秒，零自动重试，按需联网。支持逐阶段修改模型、思考与预算，可在当前浏览器保存配置。每次点击生成单独提交一个模块。检索和模型共用任务时限，供应商连接和活动间隔各有上限。作者可取消活动任务。成功模块留在检查点，取消或失败留存诊断。对正式课，四个模块齐备后，作者点击「离线组装完整课件」。组装只使用现有检查点和正文校订。

### 阶段预览与通用实验轨迹

规划完成即可查看目标和安排。正文、实验与测评各自通过后加入阶段预览。作者可从内容编辑器保存正文校订，组装时采用校订版并保留原正文检查点和回执。阶段预览不建立审核版本。

通用轨迹使用 2 至 4 种对照方案，复用 `configured-lab` 的 `state-steps`。实验逐步记录真实走到的代码行、状态与输出。`output: null` 表示无输出，`output: { "kind": "undefined" }` 表示实际值 `undefined`，普通字符串保留引号含义。未捕获异常结束轨迹。需要观察错误后的初始化时，代码中显式捕获异常并记录后续实际执行的行。

生成记录保留原始任务结论。作者可离线重验原文或校订文本，重验只返回当前结构和模块规则结果。校订通过并由作者保存后，才写入缺失模块，原响应和失败回执可继续查看。

第 11 课实验只生成现有查找实验和定义位置对照实验的标题与引导。预习预设展示 `rate` 和 `total` 的逐层查找。定义位置对照使用受控场景，程序生成代码、状态焦点和输出。其余正式课沿用主题预设或精简轨迹投影。过程和结果由作者用独立代码核对。

### 测评投影示例

正式短测评固定为一个预测、一项独立实践和两道理解或迁移题。模型填写题意、可读的代码、合理选项、正确项、观察提示和可独立验证的解析或参考步骤。零基 `answer` 必须指向本题选项，零基 `objectives` 指向计划中的已知目标。程序校验覆盖，分配题目和选项 ID，映射评分键，组装原地展开的解析和参考做法。预测和实践的代码字段只接受源码。额外键、超量题目、无效索引和 JSON 语法错误会保留为原始失败，并可以重跑同一模块。兼容只包裹单个 JSON 对象的完整 JSON 围栏，围栏正文继续通过 JSON 与 Schema 校验。作者可从失败原文校订并注明改动，组装记录保留原始失败来源。

```json
{
  "prediction": {
    "title": "先预测输出",
    "question": "下面的代码会打印什么？",
    "code": "console.log(typeof 2)",
    "options": ["number", "string"],
    "answer": 0,
    "hint": "观察被 typeof 检查的值。",
    "explanation": "被检查的值是数字 2，所以运算结果是字符串 number。",
    "objectives": [0]
  },
  "practice": {
    "title": "换成字符串试试",
    "task": "把 2 改成字符串 2，先写出预测，再比较运行结果。",
    "starterCode": "console.log(typeof 2)",
    "reference": "改成 console.log(typeof \"2\")，输出 string，因为被检查的值现在是字符串。",
    "objectives": [0]
  },
  "understanding": {
    "title": "区分值和类型标签",
    "question": "typeof 表达式的结果是什么类型？",
    "options": ["数字", "字符串"],
    "answer": 1,
    "hint": "区分原来的值与 typeof 返回的标签。",
    "explanation": "typeof 返回字符串形式的标签。",
    "objectives": [0]
  },
  "transfer": {
    "title": "检查布尔值",
    "question": "typeof false 的结果是什么？",
    "options": ["boolean", "false"],
    "answer": 0,
    "hint": "找出 false 的语言类型。",
    "explanation": "false 属于布尔类型，所以结果是字符串 boolean。",
    "objectives": [0]
  }
}
```

### 第 11 课的失败诊断

- 实验 JSON 必须包含 `lookupTitle`、`lookupPrompt`、`comparisonTitle` 和 `comparisonPrompt`。生成提示逐项列出四个字段。缺字段保留原始失败，作者可在任务记录中补齐并说明校订。
- 单层 `json` 围栏须完整包住一个合法 JSON 对象。任务回执分别记录原始 JSON 合规、提取围栏或格式无效，以及后续结构或业务校验结果。回执中的原文始终按供应商响应保存。
- 作用域独立实践的 `starterCode` 要包含学生将要移动的具名函数定义及调用。服务端进行编译语法和定义检查，参考步骤仍由模型或作者填写。起始代码交给课堂作为文本展示。

[生成协议与本地校验](../server/course-generation/modular-protocol.ts)

## Phase 04C.1 · CAS v1.0 接入

制作前，Codex 与直接制作作者按 CAS 查总纲和能力目录、写目标与作答映射、选交互层级和证据。Studio 和 CLI 继续接收严格的结构化课件，作者复核同一份技术与中文教学清单。自动检查负责给出可定位的结构与数据问题，教学结论由复核者签署。 [CAS](课程制作规范.md)

| 阶段       | 生成时注入的重点                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------ |
| 规划       | 总纲和直接先修、可观测目标、能产出证据的学习活动。规划只需提供相关模块背景                       |
| 正文       | 已通过规划的场景和目标、必要的术语与机制、同一案例及预测悬念。按课节需要使用少量参考片段         |
| 图解与实验 | 该入口支持的 Schema、操作与读图规则、可改变的条件、同源状态和能力缺口。受控投影由现有转换器生成  |
| 测评与实践 | 目标、迁移条件、反馈、预期行为和手工验证。已有机读格式约束按各入口执行。新格式按教学目标设计数量 |
| 确定性组装 | 使用通过校验的检查点、稳定身份、评分映射和选定资料快照。此步消耗 0 次模型请求                    |

模块 Prompt 在现有共用指令后注入当前阶段摘要。正文与实验的合并入口同时用两段，兼容整课使用四段，单块只用关联环节。资料摘录仍位于动态上下文末尾。模块回执保留协议版本和上下文哈希，流式回执继续记录前缀哈希。CAS 版本写入 Prompt，模块传输格式和历史回执的类型标识仍沿用已有版本。 [阶段摘要](../server/course-generation/authoring-standard.ts) · [模块 Prompt](../server/course-generation/modular-protocol.ts) · [CLI Prompt](../server/course-generation/protocol.ts)

| 规则                    | 现有可复用检查                                                                           | 进一步实施与人工判断                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 学习目标覆盖            | 组装验证可作答块的零基目标索引、范围、完整覆盖及块对应关系                               | 审核用 CAS 的「目标 → 活动 → 实际产出 → 验收证据」核对题意。只有可稳定复现的检查适合新增为回归                               |
| 课件 ID、知识关联、先修 | 总纲校验课节身份、标题、首要目标、直接先修。链接按白名单，活动身份按修订校验             | 标签与目标课实际内容、预习与正课的身份由审核确认。已有 ID 能打开也可能指向语义错误的目标                                     |
| 组件与配置              | 严格 Schema、组装环节白名单、预设范围、图节点、活动路径与引用校验                        | 浏览器执行不同输入、拓扑或操作顺序，记录重置、恢复和显示结果。配置可用也需要验证教学功能                                     |
| 实验输出与计分          | 评分键匹配选项且无孤立条目。模拟校验轨迹配置。第 13 课回归已用可信源码独立对比运行器输出 | 可复用可信样例输入、预期状态与输出的对照测试。到题面、解析和实验的语义一致性由独立推导与审核确认。当前课件源代码不由平台执行 |
| 参考资料版本与来源      | 资料库筛选审核快照。快照保存来源类别、URL、抓取日期和 SHA-256，生成回执保留对应引用      | 复核引用章节支撑的具体事实及适用版本。直接制作稿记录可定位的来源及核对日期。未来可加入缺失引用或快照不匹配的报告             |

新增检查先用离线测试确认失败样例和有效历史样例，再考虑加入入口阻断。保留校验和审核诊断，修正输出、配置或教学设计。 [组装校验](../server/course-generation/protocol.ts) · [实验校验](../shared/teaching/configured-lab.ts) · [资料库](../server/course-generation/knowledge-library.ts) · [人工审核清单](课程制作规范.md#人工审核清单)
