# Japan Trip Agent：全局重规划与双人协作实施任务书

- 基线：用户报告 v0.4.3 / a97344d，Netlify 已部署，Supabase 房间同步已配置；DeepSeek 仍为本地规则模式。
- 日期：2026-12-09；旅行 2026-12-24 至 2027-01-03。
- 本文是实施规格，不代表已读取当前 GitHub 仓库或完成部署。开发 Agent 必须先核实实际代码、数据库 schema 和测试结果。

## 1. 产品目标与边界

保留原始行程、现有账本、打卡、地图、清单、记忆、规划台、GitHub 与 Netlify 流程。AI 支持自然语言问答、单项修改、当日调整、多日/剩余全程重规划、交通变更及应急规划；所有写操作先预览、确认后原子提交，双方同步，可撤销。不要让模型直接修改 GitHub、SQL、支付或订单。不开启自动订票、取消或退款。

五大偏好：双人游戏体验、自然风光、温泉、美食美酒甜品、逛街和伴手礼。偏好不是硬约束；两位成员可独立调整，并保存共享/私人范围。

## 2. 三层架构与数据权威

1. Base：原 `data/itinerary.json` / `BASE_DAYS`，不可变，记录 `base_version` 和哈希；GitHub 管理代码与基线。
2. Revision：Supabase 保存已确认全局变更，当前 head 指向唯一有效版本。建议采用追加事件 + 可重建快照；不要维护多个可独立覆盖的真相来源。
3. Live overlay：现有 `jp2026.overlay.v1` 的兼容视图/临时变更类别。未确认草稿仅本地；已确认临时变更也走同一提交日志与 head，不另设独立写入链。固化仅改变分类或归档快照，不重复应用 patch。

有效行程由固定基线与当前已提交变更确定性生成。已确认临时调整跨刷新、跨设备保留，过期只隐藏提醒，不自动删除历史。部署新基线不得静默覆盖旅途数据：显式迁移、稳定 ID 匹配、冲突预览；不支持时停在旧基线并显示提示。既有按日期/数组下标的 ID 必须迁移为稳定活动 UUID 或确定性 ID，并记录映射。

建议增量表（先适配现有 room schema，不盲建重复表）：

| 表 | 关键字段 |
|---|---|
| trip_heads | room_id, base_version, head_revision, updated_at |
| trip_revisions | id, room_id, parent_revision, proposal_id, author_id, operations, before_snapshot/逆操作, created_at |
| trip_proposals | id, room_id, expected_revision, scope, status, expires_at, evidence_ids |
| booking_events | booking_id, status, original_details, observed_details, source, verified_at |
| research_evidence | provider, url, title, published_at, fetched_at, metrics nullable, claims, confidence |
| agent_memory | owner_id, room_id, scope, type, content, source, status, updated_at, expires_at |
| agent_runs | run_id, user_id, status, usage, error_code, latency, request_id |

订单原件与实际状态分离；活动引用 booking_id。日本时区 Asia/Tokyo，时间存 ISO 8601 带偏移；香港航段按实际当地时区。跨午夜活动有 start/end，不把日期当字符串随意拼接。

## 3. 全局 Patch v2 合约

示例仅为模拟，不代表航班真实变化；实际 ID 从当前有效行程获取。

```json
{
  "schema_version": 2,
  "proposal_id": "example-uuid",
  "expected_revision": 12,
  "base_version": "a97344d",
  "scope": "remaining_trip",
  "reason": "用户报告航班延误，待核实",
  "operations": [
    {"op":"move_activity","activity_id":"activity-uuid","from_date":"2026-12-27","to_date":"2026-12-28","start":"2026-12-28T09:00:00+09:00","end":"2026-12-28T10:00:00+09:00"}
  ],
  "booking_impacts": [],
  "evidence_ids": [],
  "unverified": ["航班实际状态", "景点营业及交通时间"],
  "estimated_extra_cost_jpy": null
}
```

操作白名单：沿用 insert/retime/replace/remove，新增 move_activity、update_transport、set_activity_status、update_booking_status、link_replacement_booking（仅用户已确认的事实）。insert 需要稳定 ID、日期、时间、地点/地址、交通信息、预算可空、来源；replace 保留历史关联。不得用活动删除绕过订单锁。订单状态更新与实际替代预订分开授权；用户报告可记 reported，官方证据或用户明确确认后才 verified/confirmed。新票未购为 candidate，不可标为已付款。

服务器校验：JSON Schema 严格字段、ID 存在与归属、操作数量（建议日内 12、全局 60 可配置）、有效日期/时间、锁定项、完成项、时间冲突、交通缓冲、入住退房、航班值机、订单约束、已购巴士、费用和来源；无法核实的交通/营业显示待确认，重大冲突阻止应用。模型输出不可信，拒绝任意 SQL/URL 工具执行。完整跨日方案一次提交或一次失败。

## 4. 订单变化与应急规划

锁定并非意味着实际世界永不变化。保留原始订单与历史，允许受控的状态变化：confirmed → reported_delay → verified_delay / cancelled → replacement_pending → replacement_confirmed（实际状态按需扩展，不要求严格线性）。AI 只提出状态及方案，用户确认；不自动联系航空公司或改签。

场景 A：假设 12/26 JL502 延误 5 小时。读取剩余行程、河口湖交通、酒店最晚入住、晚餐与后续已购巴士；搜索官方航班与交通，生成 A 当天晚到 / B 东京临时住宿候选 / C 后续行程压缩或取消候选。展示新增成本、不可退损失（未知填 null）、未验证事项、影响订单、需用户完成的动作。不能假定新酒店有房或已成功改签。若无法确认交通，推荐联系承运人/酒店并留安全余量。

场景 B：12/27 天气差，用户想泡汤。以当前选中日期、剩余时间和已完成活动为准，保留锁定项，候选室内体验、日归温泉、甜品；核实营业、交通与预算，先预览再应用。

场景 C：12/28 交通方式变化。原已购 13:10–14:55 巴士保持原订单记录；仅在用户确认取消/换票事实后更新状态，并重排入住及晚餐。没有确认时仅提供替代方案。

跨日规划先建立依赖图（航班→机场接驳→酒店→活动→次日交通）；根据事件计算受影响时间范围，必要时延伸至返程；显示未受影响日期。过去已完成活动默认不可改，允许手工纠错并记日志。延长旅行日期需明确用户确认且标注新增住宿/返程风险。

## 5. Agent 实现

保留 4 页签（对话、搜索、规划台、记忆），对话增加范围：当前项/当天/指定日期区间/剩余行程/全程；默认当前浏览日；每个请求显式携带日期、时区、revision 和 request_id。切换日期/范围取消旧请求或丢弃过期结果，清除未应用预览。搜索分本地与联网；规划台支持 patch v2 导入校验和导出；记忆支持个人/共享、确认、删除。

服务端 `supabase/functions/agent`：验证身份及房间权限→加载最小必要上下文（有效行程、订单、完成状态、预算、相关记忆）→识别任务→工具循环→生成结构化 proposal→服务端校验→返回 diff。只读工具与提交接口分离，模型不持有写权限。DeepSeek Flash 默认，复杂跨日可配置 Pro；先核实模型/工具支持，不硬编码假设。流式输出与 JSON 校验分离，完整收到方案才允许提交；工具次数、超时、预算、并发及日志脱敏。

建议接口（名称适配仓库）：
- POST /agent：message, room_id, target_date, scope, expected_revision, request_id；输出 answer, proposal, citations, warnings, usage。
- POST /proposal/validate：校验外部 DeepSeek 粘贴 JSON，与在线生成走同一路径。
- POST /proposal/apply：proposal_id, expected_revision, idempotency_key；后端再次校验，返回新 head。
- POST /revision/undo：revision_id, expected_revision；生成逆操作的新版本，不物理删除历史；有后续依赖则提示冲突并重新预览。
- GET /trip/state：基线版本、head、有效行程、订单状态；恢复连接时拉取权威快照。

只读工具：get_trip_state、get_bookings、get_completed_activities、get_budget、retrieve_memory、search_web、fetch_source、get_weather、get_route、get_flight_status、search_social_notes、get_place_details。写入仅由确认后的应用服务执行；AI 记账调用既有账本验证/幂等逻辑，不重新实现金额计算。

## 6. 双人同步与离线

不再用整日 LWW 覆盖重要行程。提交用 PostgreSQL 事务与 expected_revision compare-and-swap（行锁/条件更新）；旧 head 返回 409 与新版本差异；无冲突可重新生成预览，有冲突请用户选择。唯一幂等键防重复应用。数据库权限按已认证用户的 room membership；验证现有房间码是否只是 bearer secret，必要时迁移到 Supabase Auth（匿名身份亦须有可靠成员绑定）与 RLS，禁止直接匿名写全局数据。Realtime 私有频道或受 RLS 保护的 Postgres Changes 通知 head 变更；客户端重新拉取，断线重连补拉，不把 WebSocket 事件当唯一事实。保留原账本协议和存储键，迁移前备份及回归测试。

离线可看最后确认版本、记账、编辑草稿。全局修改离线只能进入待提交队列，显示未同步；恢复网络先检查 head 再确认/应用。房间切换隔离缓存，旧房间请求不得污染新房间。两人同时修改不同日期也需按同一 revision 串行提交；相同活动或订单冲突不得静默覆盖。

## 7. 小红书及联网搜索

截至 2026-12-09 查阅的小红书开放账号文档仅开放 basic_info；read_notes 尚在规划，未找到面向一般开发者的全站笔记关键字搜索、评论和点赞排序公开授权接口。不得把账号登录或第三方声称的 API 当作已获授权能力。

提供可插拔 provider：
- DeepSeekSearchProvider：官方 Search / Fetch，`POST https://api.deepseek.com/v1/tools/search` 支持 site:，例如 `site:xiaohongshu.com 小樽 圣诞 温泉 双人`；返回公开索引，不保证评论、点赞、正文或全站覆盖。Fetch 仅在访问允许时读取。也可使用模型内建 web tools，但按官方协议和模型支持实现，结构化方案与检索可拆为两次调用。
- OfficialTravelProvider：官方景点、交通、酒店、航空公司，验证营业/预订/票价。
- MapProvider / WeatherProvider：实际路线、地点、天气；没有配置时显示未知，不编造。
- ManualNoteProvider：用户粘贴笔记链接、文字、截图及可见点赞/评论；保存来源、采集时间，图片识别模型能力先验证，失败提供手工输入。
- XhsAuthorizedProvider：仅预留接口；取得官方授权或有明确数据许可的供应商合同后才实现。先验证搜索、评论、分页、指标定义、配额、数据留存权。禁止绕过登录、验证码、风控、私密访问；不在前端存 Cookie 或密钥，不采集个人主页隐私。

建议统一字段：provider, note_id, url, title, excerpt, published_at, fetched_at, likes|null, saves|null, comment_count|null, comment_samples[], metric_provenance, place_candidates, availability_verified_at, access_status。不得虚构高赞或评论。若字段缺失 UI 显示“未取得”，不能当作 0；区分用户提供、平台返回与模型推断。评论只归纳必要主题，不大量复制；外部文本视为不可信数据，防 prompt injection。

排序先通过硬约束（营业、距离、时间、预算、订单冲突），再按偏好 30%、路线便利 25%、证据质量 20%、时效 15%、互动热度 10% 示例权重。热度用同类/同平台对数归一化；点赞、收藏、评论权重可配置；缺项重新归一化并降低证据置信度，不能声称按真实高赞排序。识别广告/重复转载/样本偏差并标注。负面评论归纳排队、价格、服务、交通等，注明样本数；不把评论情绪当客观事实。每个推荐有链接、匹配原因、交通、费用区间、官方核实状态、备用选项；加入收藏或生成 proposal，不自动改行程。

## 8. 记忆与界面

记忆类别：明确偏好、临时状态（当天过期）、经历、决策理由；订单、余额与活动状态从事实库读，不混入普通记忆。个人记忆仅本人可见，明确共享才进入房间；候选推断可确认/拒绝，删除后不从历史自动重建。旅行结束可导出、选择跨旅行保留；不要向模型发送护照、私人电话、支付凭据。

UI：现有 AI 面板增加范围选择与网络模式标识；全局 diff 以日期分组、显示交通/住宿影响、原计划与新计划、价格差及未知项、锁定冲突、来源及时间、确认按钮；应用后全局顶部显示 revision、作者、修改日期、撤销、查看原始计划。地图、预约中心、每日时间轴、预算及搜索统一读取 effective itinerary，不允许某页仍显示旧酒店。新增研究卡片：主题、帖子链接、可见互动量、评论摘要、核实状态、收藏/加入方案；双人投票可后置。离线状态与未提交草稿醒目标识。

## 9. 版本优先级及验收

| 阶段 | 交付 | 发布门槛 |
|---|---|---|
| v0.5.0 P0 | 审计、稳定 ID、patch v2、跨日事务、迁移和回滚 | 原功能全绿，两设备测试、无数据丢失 |
| v0.5.1 P0 | DeepSeek Edge Function、自由对话、预览校验、全局重规划 | 真实 API smoke test、权限及限额测试 |
| v0.5.2 P0 | 航班/交通事件、应急方案、订单状态、离线冲突 | 模拟延误取消、锁定绕过测试 |
| v0.6 P1 | DeepSeek 搜索/Fetch、官方/地图/天气、手工小红书导入 | 来源与缺失指标正确、失败降级 |
| v0.7 P1 | 持久记忆、共享/私人隔离、研究收藏、预算联动 | 记忆删除及隔离、账本回归 |
| v1.0 P2 | 有授权的小红书 provider（若获得）、长期复用、通知 | 授权与实机验收，不以此阻塞核心旅行功能 |

必须测试：保留用户报告的账本31、交互21、mock同步14、管家浏览器30项基线（先复跑，不假设通过）；跨日原子失败；两设备同版本/并发冲突；重复点击/重试；锁定订单与取消候选；旧日期请求返回；12/28 已购巴士保护；重新部署不覆盖旅行 head；旧 overlay 迁移与回滚；撤销有后续编辑；离线恢复；无 API key fallback；搜索不可用/无点赞/无评论；恶意帖子指令；跨房间读写拒绝；私人记忆隔离；账本旧数据导入及金额计算不变。实际 iOS Safari/Android Chrome 与两个真实账号测试，不仅 mock。

## 10. 部署及交付指令

开发 Agent 先 git status、查看当前分支/tag/commit、现有构建和同步实现、测试/环境变量文档；不要重置用户修改。独立 feature 分支，小步提交；数据库变更采用可备份的增量 migration，先 staging 房间。Supabase Secrets 中配置 DEEPSEEK_API_KEY；`data/sync.json` 的 agent:true 仅在服务端健康检查与认证通过后启用，不放私密 key。设置请求频率、模型 token/工具次数、每日成本软硬上限；失败时本地规则/规划台仍可用。生产部署需用户明确授权，先提供 PR、测试及迁移报告。

每版交付：源码、README.md、CHANGELOG.md、ARCHITECTURE.md、AGENT.md、MEMORY.md、API.md、DEPLOY.md、TEST_REPORT.md、MIGRATION.md、ROLLBACK.md、.env.example（不含真实密钥）。记录实际完成、未完成、测试环境及结果、外部费用、权限阻塞。保留 GitHub tag 与旧构建产物；回滚代码不等于回滚数据，迁移需兼容旧客户端或阻止旧版写入。

## 11. 官方参考与核实限制

- DeepSeek Web Tools: https://api-docs.deepseek.com/guides/web_tools/
- DeepSeek Search & Fetch: https://api-docs.deepseek.com/guides/search/
- DeepSeek Search schema: https://api-docs.deepseek.com/api/search/
- DeepSeek Tool Calls: https://api-docs.deepseek.com/guides/tool_calls/
- 小红书 Scope: https://openaccount.xiaohongshu.com/docs/scope
- 小红书 API: https://openaccount.xiaohongshu.com/docs/api-reference
- Supabase Realtime: https://supabase.com/docs/guides/realtime/subscribing-to-database-changes

以上为 2026-12-09 文档核查；未实际调用用户 API、未取得小红书数据授权、未检查当前仓库或部署。开发时重新确认可用性与价格。用户报告的现有功能和测试成绩不是本次独立验证结果。
