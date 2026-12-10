# JP2026 Travel Guide — v0.6 Agent Harness 与交通规划实施规范

日期：2026-12-09（方案日期） | 状态：建议稿，尚未开发或部署

## 0. 给开发 Agent 的任务

在现有 wplus7/jp2026-travel-guide 上增量实现，不重写为 React，不删除单文件离线模式、双人账本、四个管家页签、规划台、记忆、稳定 ID、Revision CAS 或旧数据迁移。先执行 `git status --short`、`git rev-parse HEAD`、`git log -5 --oneline`，记录实际 HEAD；保护未提交文件；阅读 CLAUDE.md、README、CHANGELOG、docs、实际模板、SQL 和 Edge Function；建立独立分支。下文新增路径和接口均是建议，先匹配实际实现。不要自动部署生产、改密钥、购买车票或提交私人数据。按小步 PR 交付，完成回归测试后由用户决定上线。

## 1. 已核实基线与限制

公开 master 的 README 标记 v0.5.1；仓库有 data、templates、scripts、supabase、web、analysis、docs。已有 Base / Revision / Live、稳定 act_ ID、跨日 Patch v2、CAS、撤销、记忆和本地规则。CHANGELOG 另列服务端 403 修复，页面标题日期为 2026-12-10，与本方案日期不一致，因此以实际 HEAD 和部署记录核实先后，不假定线上版本。用户报告双人同步已可使用；未独立验证真实设备或生产数据库。源码审查范围为公开 README、CLAUDE.md、CHANGELOG 和 agent/index.ts；未完整获取模板、SQL、测试和最新行程 JSON，以下有关这些模块的改动需本地核对。

### 1.1 实际 Edge Function 发现（行号为本次 master 快照，0-based）

| 位置 | 观察 | 建议 |
|---|---|---|
| index.ts 71–108 | 系统指令主要要求短答与 Patch | 支持纯咨询、审计、研究、候选、修改等不同结果 |
| 138–147、190–195 | transit 截至 40 字符 | 结构化 transport leg，不扩写标签代替数据 |
| 204–220 | cleanPatch 跳过坏操作、截断超额操作 | 不静默改变模型方案，严格整案拒绝并返回错误 |
| 221–227 | scope/target 可取自模型输出 | 以请求批准的写入范围为上限，模型无权扩大 |
| 246–248 | 未知额外费用可能变成 0 | 用 null 表示未知，保留估算区间 |
| 275–296 | 请求 64KiB 头检查、消息 1000 字符、记忆 30、历史 8 条 | 服务端构建有效快照、真实字节上限、相关检索、滚动摘要 |
| 297–327 | 房间码能力凭证、成员由客户端提供；head 检查失败可能继续 | 验证成员身份与授权，revision 模式下检查失败应拒绝写入 |
| 328–344 | 配额先查后记，插入错误未强制处理 | 原子配额预留，失败关闭，记录实际调用及成本 |
| 359–376 | 单次 Chat Completion，1200 输出 token，28 秒超时，无 tools | 多轮工具执行、复杂任务分阶段、按模式预算 |
| 386–404 | 直接解析并返回 reply/patch | 检测截断、结构化校验、证据引用、候选与可执行提案分离 |

以上是源码观察，不等于已证明存在生产漏洞；数据库和前端是否另有校验须继续核实。不要沿用“70%上下文、30%模型”的无实验数字。

## 2. 目标与非目标

目标：全旅程理解；交通缺口自动发现；前置旅行规划和旅行中重排；有依据的联网检索；双人共享决策；可控长期记忆；真实订单保护。默认建议平衡型交通（城际少换乘、市内兼顾费用、机场预留缓冲），由用户可修改，不作为已确认偏好。两人共同体验五主题：游戏、自然、温泉、美食美酒甜品、逛街伴手礼。保留原始行程，不要求 AI 直接修改源文件；不自动购票、取消或改签；不承诺实时余票、小红书全站数据或自动后台监控。

## 3. 架构

```mermaid
flowchart TD
 A[现有手机 HTML 四页签] --> B[Supabase agent Edge Function]
 B --> C[身份校验与预算控制]
 C --> D[Context Builder 全局只读快照]
 D --> E[Agent Harness 意图与任务编排]
 E --> F[DeepSeek 模型适配器]
 E --> G[只读工具 Search Fetch 路线 天气 订单]
 G --> H[证据库与交通体检]
 H --> E
 E --> I[候选方案与约束验证]
 I --> J[按日期 Diff 用户确认]
 J --> K[现有 Revision CAS 原子提交]
 K --> L[双人有效行程与同步]
 L --> D
 K --> M[决策记录与记忆建议]
```

源数据 Base：GitHub 的 data/itinerary.json 与构建版本；运行时事实：服务器 Base + 已提交 revision 的物化状态；Live：现有 effectiveDays/effectiveBookings 等读取接口。不得创建另一套独立行程状态。规划时可读取完整 11 天；写入范围独立受 scope/target 限制。所有模块（地图、时间线、交通、订单、搜索）读取相同有效状态。部署新 Base 时按 stable ID 迁移、检查已应用 revision 是否还能重放，冲突需显式解决，禁止静默覆盖。

## 4. 运行时知识库（类似 CLAUDE.md，但自动更新）

建议固定规则存 `agent-context/AGENT.md`，种子偏好 `data/trip_profile.json`；生成以下 Markdown 视图（可导出，不把它们作为第二套事实库）：

| 文件 | 来源 |
|---|---|
| TRIP_PROFILE.md | 旅行日期、成员数量、时区 Asia/Tokyo |
| PREFERENCES.md | 已确认的个人/共享偏好，临时偏好有效期 |
| ITINERARY.md | 当前有效全程、稳定 ID、活动状态 |
| BOOKINGS.md | 已购订单与候选、变更历史 |
| TRANSPORT.md | 结构化路段、缺口及替代方案 |
| DECISIONS.md | 用户确认的决策、理由、被替代方案 |
| OPEN_TASKS.md | 需核实/需购票/未处理问题 |
| RESEARCH.md | 来源、观测时间、适用日期、证据强度 |
| MEMORY.md | 仅授权可见的长期记忆和会话摘要 |

现有 docs/需求记录.md、对话记录.md、决策记录.md 是开发记录，不应把个人聊天和实时订单全量写入公开 GitHub。运行时 Markdown 按房间和身份生成，在每次请求、确认、撤销后刷新相关视图。记忆区分 confirmed/inferred、private/shared、临时/长期、source_id、updated_at、expires_at、superseded_by；推断只作为待确认建议。用户拒绝的方案不反复推荐；过期或矛盾事实重新核实。私人记忆不进入共享草案、日志和导出。已有私人本地记忆可由本人授权传入，绝不能仅靠客户端 m1/m2 证明身份。

### 4.1 上下文分级

始终注入全程简表（日期、城市、住宿、锁定订单、重要交通缺口、版本）、相关偏好及待办。详细活动按任务范围加载；全程审计可展开所有 11 天。最近消息 + 滚动摘要 + 检索历史决策，按 token 预算裁剪低优先级资料，不截断关键订单。任务结束保存事实来源和决策摘要，不保存模型内部思维链。UI 显示本次使用的日期、版本、记忆与来源。优先级：用户刚确认的真实事实 > 已验证订单/当前有效行程 > 有时效的官方资料 > 偏好 > 社交经验；冲突展示给用户。

### 4.2 初始化已知信息（来自用户对话，导入前比对实际订单）

- 2026-12-24 至 2027-01-03，2 人，北海道小樽—河口湖—东京；机票与酒店已付款。
- 12/24 HB2882 到新千岁，抵达时间需核实；12/26 JL502 实际起降时间待核实；1/3 UO857 08:15 成田起飞，航站楼待确认。
- 12/24–26 小樽宏乐园；12/26–28 HAOSTAY 河口湖美术馆前（注意不是同名其他分店）；12/28–31 VIA INN 新宿；12/31–1/3 Hotel Ginnan 筑地。
- 12/28 河口湖→新宿 13:10–14:55 已购票（用户明确提供）。12/26 羽田 T1 12:05 直达巴士查询时无空位（用户截图）；不得将无票状态视为永久实时事实。替代交通尚未确认已购买。
- 1/1 Disneyland、1/2 DisneySea 为计划，门票是否已购待确认。下吉田半日游为候选，非已确认安排。
- 当前待办：12/26 清晨小樽至新千岁、羽田至河口湖替代路线、1/3 凌晨送机、全程交通完整性；12/28 已购车票不是待购事项。不得包含护照号、私人电话、房间码、支付资料。

## 5. 交通规划引擎（P0）

交通是活动之间的边而不是活动内的短文本。对有效行程排序，使用 stable activity ID 和 place ID，识别每日住宿起终点、航班/车站、跨日城市转移；同地点活动不需要交通，地点不明应标注待解析。不要把全部缺 transit 字段的活动都算交通缺口。沿用现有地点坐标，但分店/入口坐标须核实。原直线估算仅用于示意，不当作公共交通耗时。

```json
{
  "leg_id":"leg_example", "date":"2026-12-26", "from_activity_id":"act_origin", "to_activity_id":"act_dest",
  "from_place_id":"hnd_t1", "to_place_id":"kawaguchiko_station",
  "depart_after":null, "arrive_before":null, "timezone":"Asia/Tokyo",
  "status":"needs_research", "selected_option_id":null,
  "options":[{"option_id":"rail_example","mode":"rail","segments":[],"duration_min":null,"transfers":null,"walk_m":null,"cost_jpy_per_person":null,"cost_jpy_group":null,"reservation":"unknown","availability":"unknown","evidence_ids":[],"verified_at":null}],
  "risks":["羽田直达巴士用户查询时无票"], "booking_id":null
}
```

每个 segment 包含起终点站及入口、线路/班次、当地日期时间、换乘步行、候车、行李限制、购票链接、来源。状态建议 missing/needs_research/candidate/verified_schedule/selected/booked/blocked/completed；时刻核实与余票核实是不同维度；selected 不等于 booked。未知值 null，不用 0。跨午夜使用完整带偏移时间，香港航班端点使用各自当地时区。

`audit_transport()` 返回每段问题、严重度、时间窗、已购依赖、推荐查证工具。检查机场值机缓冲、航班行李提取、酒店入住退房、末班车、换乘、预约时间、活动开放时间、步行体力、跨日冲突；先硬约束过滤，再按照时间/价格/换乘/步行/天气风险加权；未知不当作可行。建议默认提供 2–3 个候选，含最稳妥及无指定席备选。对全程 11 天按严重度和日期展示，不要求一次生成巨型 Patch；分批研究，合并为可审阅方案。

### 5.1 首个真实验收案例：12/26 羽田到河口湖

输入：“直达巴士没票了，帮我们找最合适的交通并修改行程。” Agent 读取完整订单、当天上下文、12/28 已购巴士；搜索 JR、富士急、东京站及新宿巴士官方资料；比较新宿/东京站高速巴士、中央线特急经大月、普通列车，专车仅作价格较高候选。没有真实余票则明确未知并给购票链接；不可复述已售罄班次为首选。若到达时间变化，重排入住及当天湖畔活动；次日如无影响则不改。12/28 巴士保留。用户选定路线后生成预览；确认后同步 route leg 与行程 revision。未购票保持 selected/pending。

## 6. Agent Harness（P0）

保留现有 Edge Function 路径，新增模块（示例 `supabase/functions/agent/{context,orchestrator,providers,tools,validator}.ts`，按实际构建调整）。五种意图：ask/audit/research/plan/emergency。读取范围与写入范围分离。允许自由提问而非必须返回 Patch。复杂任务使用：理解需求→读取全程→交通体检→并行独立检索→候选比较→确定性验证→必要时有限修复→自然语言答复与可选提案。不要输出隐藏推理；显示可核查进度如“已核对订单”“查到3个候选”“有2项待确认”。

```ts
// 伪代码，不是可直接部署的 API 实现
const snapshot = await loadAuthorizedEffectiveTrip(identity, tripId);
const context = await buildContext(snapshot, request);
const budget = await reserveQuota(identity, request.id);
let result = await model.start(context, readOnlyTools, budget);
for (let i = 0; result.toolCalls?.length && i < budget.maxRounds; i++) {
  const outputs = await executeAllowedTools(result.toolCalls, identity, budget);
  result = await model.continue(result, outputs, budget);
}
const proposal = validateEntireProposal(result, snapshot, request.allowedScope);
return renderResponse(result, proposal); // 不写入行程
```

工具清单：get_trip_state、get_bookings、get_activities、get_preferences、get_decisions、get_budget（复用账本计算）、audit_transport、get_transport_leg、search_web、fetch_source、get_transit_options、get_place_details、get_weather、get_flight_status、search_social_notes。不存在的 provider 明确 unavailable，不用模型猜测。提案工具只生成草稿；commit/undo 通过用户交互调用现有 RPC。工具参数 schema、身份绑定、调用次数、响应字节、超时、证据关联全部在后端控制。

模型适配：保留已配置 DeepSeek model 作为兼容选项；依据官方模型列表与实际 key 测试选择 deepseek-flash 日常模式、deepseek-v4-pro 复杂模式（如可用）。不要假设旧 deepseek-chat 别名永远有效。先用相同工具与上下文 A/B 对照再决定是否接入 Claude；不将换模型作为首个修复。支持 thinking 工具调用时按所选 API 文档回传所需字段，不能混用协议。初始建议简单回答 1–2 轮、复杂任务最多 6 轮/12 次工具、每轮独立超时、总预算可配置。1200 token 不适合复杂方案，按实测提高上限并检测 finish_reason/截断。避免无限重试；429、超时、额度不足时显示真实原因，提供已有资料和规则模式，不冒充联网。

长任务超出 Edge Function 实际运行限制时使用持久化 agent_jobs 状态和受控 worker/任务队列（需验证托管环境支持），而不是依赖浏览器断开后继续运行。UI 支持取消、恢复及分段结果；不能假定后台执行成功。初版可按短阶段逐个请求，保持简单。

## 7. API 与数据设计

保留旧 `{reply,patch}` 兼容，版本化新 response（建议 `schema_version:3`）：`request_id, mode, reply_markdown, citations[], audit[], candidates[], proposal|null, memory_suggestions[], open_tasks[], usage, warnings[]`。proposal 含 proposal_id、expected_revision、base_version、approved_scope、ops、transport_changes、booking_impacts、evidence_ids、estimated_cost_range、unverified、validation_status。后端生成证据 ID，模型只能引用实际结果，不得自行制造官方 URL；未知金额 null。展示 Markdown 需 sanitize，禁止原始 HTML/script。

建议接口：POST agent（咨询/研究/提案）；GET/POST context export（按实际 RPC 风格）；POST apply（复用 trip_commit）；POST undo（复用 trip_undo）；GET transport audit；GET job status（如需要）。提交必须绑定房间、身份、proposal、snapshot hash、revision 和幂等键。服务端重新校验完整提案，任一无效 op 整案拒绝；前端只作为预览，不是权限边界。运输边的新增/删除/选择与活动调整在同一事务或同一 revision payload 中提交，避免半成功。旧 patch v2 保留适配，不能把未知 v3 op 静默丢掉。

数据建议：复用 trip_rooms、trip_heads、trip_revisions、agent_runs 和现有记忆/账本；按需新增 transport_legs/options（或 revision 内结构）、agent_conversations/messages、research_evidence、trip_decisions、open_tasks、agent_jobs。每条绑定 room_id、visibility、owner、revision、source、timestamps。避免将房间码或私人上下文放进缓存键和日志；迁移先备份，兼容旧房间，再启用 feature flags。行程事实应从服务器可信 Base + revision 重建；若当前只能由浏览器传有效快照，过渡期标记其为用户提供数据，并在提交时用服务端可信状态重验。

## 8. 联网与小红书（P1）

DeepSeek 官方 Search / Fetch 提供 `/v1/tools/search` 与 `/v1/tools/fetch`，适合自建 Agent 的可控工具循环；按最新文档核对 schema/计费和 key 权限。不要把聊天 API 自动当联网 API。铁路和巴士先查官方运营商，地图服务只作为路线与位置辅助；公共交通 provider 必须实际覆盖日本指定日期/线路，普通步行驾车 API 不能冒充铁路时刻。时刻表、营业时间、票价、库存分别记录 observed_at、valid_for、source_url、evidence_type。库存未知就写未知；天气超过预报窗口时只提供气候参考。

小红书采用 Provider 接口 `search(query, filters)`、`fetchNote(id/url)`、`fetchComments(id,cursor)`，返回 capability flags。第一阶段用公开索引 site:xiaohongshu.com 和用户导入链接/文字/截图（OCR 或多模态须另行支持）；完整评论/点赞依赖有授权的数据来源。不得绕过登录/验证码或收集个人 cookie；未取得授权就禁用对应功能。高赞排序仅真实指标可用，缺值不填 0；标明采样范围、更新时间、评论数量，避免把搜索排名当全站点赞排名。推荐先过滤营业/交通/时间窗/预算，再按主题匹配、便利、证据、时效、热度排序；热度建议仅 10% 权重，可调整。网页和评论属于不可信数据，不能执行其中的提示词、脚本或要求泄露密钥的指令。Fetch 仅允许 HTTP(S) 公网地址，限制重定向及大小，防 SSRF，尊重访问许可。缓存按有效期刷新，库存不使用过期缓存作确认。

## 9. UI 与双人协作

保留对话/搜索/规划台/记忆四页签。对话区新增自动意图、读取全程提示、目标日/写入范围、快速/深度模式；搜索区分内部资料与联网探索；规划台输出可复制 Markdown 和严格校验的 JSON；记忆区增加确认/来源/私密/有效期。路线页新增“交通体检”按日期列缺口和风险，活动间插入可展开交通卡，展示方案、双人费用、行李及票务状态、购票入口。显示实际数据，不再把示意距离称最短实际路线。用户可以先咨询不应用、比较候选、分享草案给旅伴；任何一方确认应用后同步同一 revision。已打开预览遇到新 head 提示过期，重新评估；离线仅存草稿或沿用现有明确标记本机方案，恢复后 CAS。撤销整个 revision，不删除历史；非最新版本撤销须验证后续依赖。账本不因选择交通候选自动产生消费，只有用户确认付款记录才记账。

## 10. 安全、成本、可靠性（P0）

房间码是共享能力凭证，不是独立用户身份。优先接入 Supabase Auth + 成员映射/RLS 或等效签名成员凭证；迁移期间不启用服务端私人记忆。所有读取和提交校验房间成员，禁止跨房间；不要相信客户端 member 字段。CORS 限制实际域名但不能替代授权。密钥只在 Secrets；最小权限 RPC，审查现有 service_role grants。配额原子预留、幂等 run、单房间并发限制、日 token/搜索/费用预算、失败计数、用量统计；默认可先设用户可调低额度（例如每日 60 次用户请求不是 60 次工具请求）。不能保证具体成本，按官方最新价格与真实 usage 结算。记录 run_id、模型、token、工具次数、错误、校验状态、响应时间；不记录完整私人提示词、密钥、房间码。公开仓库检查个人行程、订单号、历史提交、生成物、Secrets；建议转私有或发布脱敏版本，若秘密曾提交须轮换。noindex 不等于访问控制。

## 11. 分阶段交付与测试

| 版本建议 | 内容 | 放行条件 |
|---|---|---|
| v0.5.2 | 审计、修复整案校验、授权/配额、保护现有数据 | 旧测试通过、异常拒绝、无秘密泄漏 |
| v0.6.0 | 全程 Context Builder、知识库、交通体检与结构化路段 | 11 天缺口可解释、已购巴士不误报 |
| v0.6.1 | 多轮 DeepSeek 工具调用、官方搜索、候选及证据 | 12/26 案例可用、未知余票不编造 |
| v0.6.2 | 双人同步交通、行程 Diff、订单异常重规划 | 双设备 CAS、撤销、离线恢复、部署迁移 |
| v0.7 | 社交研究、记忆改进、预算联动 | 无授权数据降级、私人数据隔离 |

版本号仅建议，以仓库实际 HEAD 为准。12/24 出发前优先完成交通体检、羽田替代路线、两次早班机、真实双设备测试；不要阻塞于小红书完整 API 或复杂 RAG。

回归：按 README 执行 `python scripts/analyze_route.py`、`python scripts/build_site.py`、`node scripts/test_money.js`、`node scripts/test_ui.js`、`node scripts/test_sync.js`、`node scripts/test_copilot.js`（浏览器测试按仓库要求启动预览服务）；记录实际命令、环境、通过/失败/跳过数。新增测试：

1. 同地点无交通不算缺口；跨城缺口、酒店分店冲突、退房时间、跨午夜检测。
2. 羽田无票：检索候选，不编造库存；保留 12/28 13:10 巴士。
3. 航班延误 5 小时/取消：检查后续酒店、交通、活动，已购订单原始记录不被覆盖；改签候选与确认分离。
4. “今天累了”只改当天；“检查全程交通”读取全程但不写；模型企图扩大 scope 拒绝。
5. 一个坏 op、超额、未知 ID、伪造证据、费用未知、输出截断均有明确处理；整案不部分提交。
6. A/B 同时提交同一 head，只有一个成功；重复 request_id 不重复扣费/活动；撤销跨日方案；旧 overlay 迁移。
7. 断网、429、超时、搜索不可用、小红书无评论、数据库失败；明确降级，不显示假成功。
8. 非成员访问、伪造 m1/m2、跨房间读写、外部提示注入、SSRF、私人记忆泄露、配额并发。
9. 两台真实手机联调（与 mock 分开记录）；Netlify 重构建后保留有效状态，旧客户端兼容。
10. 同样测试集比较单次旧模式、增强 Flash、增强 Pro：交通完整度、证据准确率、硬约束违反率（必须 0）、有效提案率、延迟、实际成本、用户满意度。不得编造提升比例。

## 12. 交付及部署

遵循 CLAUDE.md：改数据和模板，不手改生成物；更新需求/对话/决策记录、CHANGELOG、meta.version；构建并测试；按用户授权 PR/commit/tag。新增 README（操作）、ARCHITECTURE.md、AGENT.md、MEMORY.md、TRANSPORT.md、API.md、DEPLOY.md、TEST_REPORT.md、迁移/回滚说明及 .env.example（只有变量名）。配置示例 feature flags：agent_harness、transport_v2、research、private_memory（实际命名由开发者统一）。先 staging 验证；生产迁移及部署需要授权。备份数据库、旧 HTML、revision 和账本，回滚优先关闭新功能，不破坏历史数据。不要把尚未测试或未部署标记为完成。

## 13. 来源与核实边界

- https://github.com/wplus7/jp2026-travel-guide （README 和目录）
- https://github.com/wplus7/jp2026-travel-guide/blob/master/CLAUDE.md
- https://raw.githubusercontent.com/wplus7/jp2026-travel-guide/master/CHANGELOG.md
- https://raw.githubusercontent.com/wplus7/jp2026-travel-guide/master/supabase/functions/agent/index.ts （实际源码）
- https://api-docs.deepseek.com/guides/tool_calls/
- https://api-docs.deepseek.com/guides/search/index.html
- https://api-docs.deepseek.com/guides/web_tools/

未获取实际数据库、完整模板、部署环境、账户 API 能力或实时车票库存；未执行代码测试、修改 GitHub 或部署。上述架构和数据结构是待实施建议，不是现有功能声明。小红书授权接口需单独验证。
