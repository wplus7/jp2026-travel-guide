# 日本行程 2026 · 北海道—富士山—东京

王嘉琪 2026/12/24 – 2027/01/03 的 11 天行程。手机优先、离线可用的单文件网页，含每日安排、地图示意、回头路分析、注意事项、可增删改的出发清单、两人花销账本（可选的云端同步），以及能回答问题、做交通体检、比较方案、临时改行程的 AI 行程管家（v0.14.0-preview.1 冬日浅色地图 + 碰撞优化 + v0.13.0 日本境内地图 + 区域定位 + v0.12.0 在线日本底图 + 聚合点 + v0.11.0 可缩放真实地理路线 + v0.9.1 机酒订单折叠 + 行程卡去贴纸 + v0.9.0 滚动对话摘要 + 12/26 机票巴士更正 + v0.8.0 房主事实纠错 + 锁定订单改时间 + v0.7.1 封面再放大 + 底部导航贴底 + v0.7.0 旅行封面 + v0.6.9 确认项可打勾 + v0.6.8 清单增删改 + HKD 折算 + v0.6.7 名称地图 + 主题记忆 + v0.6.6 旧页面更新提示 + v0.6.5 记账确认 + 机酒地图 + v0.6.4 官方链接兜底 + 偏好 Markdown + v0.6.3 工具循环 + v0.6 问答优先 + v0.5 三层架构 + revision CAS）。

## 30 秒打开

- **手机**：把项目根目录的 `日本行程-2026.html` 发到微信「文件传输助手」/ 邮件 / AirDrop，用手机浏览器打开。
  - iPhone Safari：分享 → 添加到主屏幕
  - Android Chrome：菜单 → 添加到主屏幕
- **在线版**：在个人设备上按 `docs/部署.md` 部署（当前用 Vercel 直传；Netlify 因免费额度暂停保留作回退），得到一个固定网址。
- **电脑预览**：双击 `web/index.html`，或
  ```bash
  cd web && python -m http.server 8000
  # 手机同 Wi-Fi 访问 http://<电脑IP>:8000/
  ```
- 页面本身仍是单文件，没有外部 JS / CSS；在线真实地图需要网络加载瓦片，飞行模式或瓦片失败时自动回退到内置 SVG 示意图；备注、打卡、清单勾选存在浏览器本机。

## 页面里有什么

| 标签 | 内容 |
|---|---|
| 行程 | 11 天逐日时间线、交通、酒店、当天提示；可打卡、写备注、左右滑动换日；底部「行程管家」可临时调整并撤销 |
| 路线 | 地图 / 分析两个分段：在线日本底图（国土地理院 / OSM）上的**日本境内**全程与单日路线，全程可一键切到「全日本 / 北海道 / 富士山 / 东京」；支持双指 / 按钮缩放、拖动、聚合点展开、箭头方向、交通方式、距离/时间、Google Maps 停靠点；计划路程 vs 最短路径、顺路度、7 条调整建议 |
| 花销 | 两人账本：总览、明细、结算；日元总额下方显示 HKD 折算；8 个分类、4 种币种、分摊、转账、预算、导入导出；管家只给待确认草稿，确认后才写入 |
| 贴士 | 天气穿衣、交通、支付免税、年末年始、迪士尼、温泉、紧急电话等 10 类 |
| 清单 | 33 项出发清单，支持手动增删改与勾选；加入房间后按项同步，管家也能提议修改 |

### AI 行程管家（v0.14.0-preview.1）

- **冬日浅色地图（v0.14.0-preview.1，预览）**：路线地图换成国土地理院 `pale` 浅色底图 + 低饱和暖色滤镜，富士紫路线、白色描边；标题卡压到 48px，390×844 首屏地图高度从 340px 增至 490px。聚合点显示「地名 ×数量」（如 `小樽 ×3`），地名标签放到图钉上方并做碰撞隐藏；状态按钮明确区分「在线底图 / 底图加载失败 · 重试 / 离线 · 无网络」。仅预览分支，未部署生产，详见 `docs/preview/winter-atlas/` 与 `TEST_REPORT.md`。
- **日本境内地图 + 区域定位（v0.13.0）**：全程与单日地图都不再画香港和香港往返航段，只显示日本境内动线；全程图新增「全日本 / 北海道 / 富士山 / 东京」区域快捷定位，只移动视窗，不改变路线和停靠点。香港往返仍可在每日行程查看。
- **在线日本底图（v0.12.0）**：路线地图改用 Leaflet + 国土地理院 / OpenStreetMap 瓦片，放大是清晰的地图细节而不是放大一张 SVG；日本境内低倍用标准地图看地形、高倍用淡色地图让路线更醒目，香港等境外区域用 OSM 兜底。
- **聚合点（v0.12.0）**：全国尺度下东京圈、小樽圈的点位会聚合成带数字的圆点，点一下放大 / 展开；单日地图保留当天全部停靠点，放大后自动拆开。离线或瓦片加载失败会自动回退到内置 SVG 示意图，左上角可手动切换。
- **可缩放真实地理路线（v0.11.0）**：箭头标前进方向、颜色区分日期、数字标顺序；全程用城市级节点，单日保留当天全部停靠点。支持双指捏合、拖动、按钮和双击缩放。
- **订单详情折叠进清单（v0.9.1）**：日头不再堆城市贴纸、酒店大卡和订单卡；机票 / 巴士 / 门票 / 酒店作为可折叠详情挂在对应行程项下。收起时仍显示起飞到达时间、航班号、状态和 Google Maps 入口，展开才看订单号、来源、航线与备注。
- **12/26 机票显示修正（v0.9.1）**：`flights` 数组与订单同步为 JL502 **08:50 起飞 / 10:25 到达**，并从「出发前优先确认」移除该项，不再出现「待确认 → 待确认」。
- **滚动对话摘要（v0.9.0）**：每轮由模型用不超过 120 字概括对话主题、已确认结论和未决事项，存在 `jp2026.agent.summary.v1` 并在下一轮回传；聊天记录仍只回放最近 8 条，但更早的内容通过摘要延续，不额外增加模型调用。
- **手机回答更短（v0.9.0）**：`reply_markdown` 默认不超过约 350 字 / 8 行，先结论后 2–3 条理由；需要详细方案时再展开，回答上限没有提高。
- **房主事实纠错（v0.8.0）**：机票 / 订单原始时间录错时，房主可让管家生成“事实纠错”方案（op 上带 `unlock:true`），用 `update_booking` 同时更正订单与每日行程；预览会提示解锁几项，点应用后自动解锁。非房主仍不能改锁定项。用户说「按这个改 / 应用」时管家必须给出可应用方案，而不是只回答。
- **顶部旅行封面（v0.7.1）**：深青蓝主视觉放大到约 222px，含雪山线稿、暖色光晕、`雪国 · 富士 · 都市` 副标和「小樽 → 河口湖 → 东京 → 回程」路线条；问 AI / 快速记账 / 出发待办为封面内玻璃按钮。390×844 实测行程约占 62%。
- **底部导航贴底（v0.7.1）**：菜单栏改为左右贴边、底部贴底的整条导航，顶部有分隔线与投影，不再悬浮在行程中间；兼容 iPhone 底部安全区。
- **出发前确认可打勾（v0.6.9）**：顶部「出发前优先确认」的 5 项待核实信息可逐项勾选，计数显示 `已完成/总数`；全部勾完后卡片自动收起，并给「撤销」；勾选状态按项同步给房间里的另一台手机。
- **首屏不再显示天数统计行（v0.6.9）**：移除「11 天 / 4 城 / 10 晚 / 4 酒店」，顶部更紧凑；确认项全部完成后行程起点进一步上移。
- **清单可增删改并同步（v0.6.8）**：每项都有独立 `updatedAt`，同步时按项合并而不是整表覆盖；删除保留 tombstone，另一台手机的旧列表不会把删掉的项加回来。管家收到 `context.checklist` 后只输出 `checklist_ops` 草稿，点「应用」后才写入。
- **首屏给行程留出约 2/3（v0.6.8）**：压缩顶部 hero、统计、快捷入口和日期条；390×844 实测行程卡片从 y≈286 开始，占可视高度约 2/3。
- **总花销带 HKD 小字（v0.6.8）**：日元总额仍是最大数字，下面一行显示 `≈ HK$xx（按 1 HKD = ¥19.4）`；汇率未设置时明确显示无法折算。
- **地图按名称搜索（v0.6.7）**：酒店 / 机场 / 景点的地图链接使用「名称 + 地址」查询，打开就是带店名和电话的地点卡片，不再是经纬度图钉；路线仍按经纬度精确规划。
- **主题偏好会记住（v0.6.7）**：手动选「浅色 / 深色」后，下次进入保持该选择，不再被系统颜色覆盖；选「跟随系统」才随系统切换。
- **旧页面会提示刷新（v0.6.6）**：页面打开或从后台回前台时会读取 `version.json`；发现线上版本更新就提示「页面有新版本，刷新后生效」。旧版页面不会发送账本成员、也没有记账确认卡，看到提示请务必刷新。
- **记账先确认，不假称已写入（v0.6.5）**：管家没有账本写权限，只在回答下方给「记账确认 · 还没有写入账本」草稿（金额 / 币种 / 分类 / 付款人 / 分摊 / 日期）。点「确认记账」后才写本机；加入房间并开启同步时排队发给对方，否则明确提示“这笔不会同步给对方”。服务端还会改写“已记好 / 已入账 / 已同步”等假完成说法。
- **机票酒店一键地图（v0.6.5）**：每日卡片直接列出航班号、起降机场与时间、航站楼、确认号，以及酒店地址、电话、入住退房和订单状态；机场 / 酒店 / 景点都有 Google Maps 链接，跨日移动给起终点路线，退房项自动指向前一晚酒店。
- **先回答，再决定改不改**：自动区分回答 / 行程体检 / 方案研究 / 调整 / 应急；普通问题不会强行变成改行程。
- **全量视野**：每次请求都带完整 11 天行程、住宿、预订、长期偏好和交通缺口；`scope` 只限制可修改哪里，不限制 AI 阅读哪里。
- **结构化回答**：交通体检、候选方案对比（耗时 / 费用 / 换乘 / 优缺点 / 可信度）、待确认事项、来源与假设分开显示；未知金额显示“待核实”，不填 0。
- **对话**：选择「累了 / 冷 / 下雨 / 不想排队 / 想喝酒 / 想吃甜品 / 帮我补交通」，或在输入框自由提问；调整方案先显示按日期分组的 diff，确认后才写入，可随时撤销。
- **范围**：当天 / 日期区间 / 剩余全程 / 全程；切换范围会取消未应用预览。模型和客户端都不能自行扩大范围。
- **跨日调整**：支持 `move_activity`、`update_transport`、`set_activity_status`、`update_booking_status`、`update_booking`；单日最多 12 个操作，整案最多 60 个，任一失败整案不生效。
- **服务端整案校验**：不存在的 ID、锁定/已完成项、越界日期、非法时间、编造订单都会导致整案拒绝，不再静默丢弃坏操作。
- **搜索**：一次搜全部 11 天行程、预订、贴士和记忆；点结果直接跳到对应日期。
- **本地模式**：不配置任何后端也能按日期/关键词查已存行程，并覆盖 6 类高频临时调整（只改当天）。
- **规划台**：把当前行程、预订、待确认和记忆打包成上下文，复制到 DeepSeek 等外部 AI，再把返回的 JSON 粘回来校验、预览、应用；网页里不需要放 API Key。
- **DeepSeek 模式**：部署 `supabase/functions/agent` 并在 `data/sync.json` 设 `"agent": true` 后启用；Key 只存在 Supabase Secrets。
- **联网工具循环（v0.6.3）**：需要查实时信息时，管家会在同一轮对话里调用 `search_web`（DeepSeek 官方 Search API）、`fetch_source`（官方 Fetch API，抓官网原文）、`get_weather`（Open-Meteo）；最多 4 轮 / 12 次调用，单次 30 秒、整轮 90 秒，超时或失败自动退回已有资料回答。
- **证据编号**：每次工具结果生成 `evidence_id`；回答里的来源只有匹配本次证据才标「已核实」，否则标「未联网核实」。交通方案声称 `verified` 但没有本次证据时，服务端自动降级为 `estimated` 并写警告。
- **官方蓝色链接兜底（v0.6.4）**：工具关闭、失败或本次零来源时，服务端会按问题关键词（羽田 / 成田 / 河口湖 / 北海道 / 天气 / 迪士尼 / 航班）附加 1–4 个官方页面，前端显示成蓝色的「官方查询入口 · 可直接打开」；回答正文里的裸 URL 也会自动变成可点击链接。这些页面标为“官方入口”，不冒充本次实时结果。
- **偏好 Markdown（v0.6.4）**：记忆页可直接写 Markdown，支持导出 / 导入 `.md`、一键载入仓库版 `PREFERENCES.md`；内容随房间同步，并作为 `context.preferences` 发给管家。仓库版只是种子，不含密钥或支付资料。
- **工具轨迹**：回答下方可展开「本次查了什么」——每次调用的工具、参数、成功/失败和来源数，便于判断 AI 是查到的还是猜的。
- **SSRF 防护**：`fetch_source` 只允许公网 http/https，拒绝 localhost、私网/链路本地地址、带用户名密码的 URL；工具返回内容按不可信数据处理，不能覆盖系统指令。
- **开关**：Supabase Secret `AGENT_TOOLS=0` 可整体关闭联网工具（退回 v0.6.2 的单次回答）；`AGENT_MAX_ROUNDS`、`AGENT_MAX_TOOL_CALLS`、`AGENT_TOOL_TIMEOUT_MS`、`AGENT_LOOP_DEADLINE_MS` 可调上限。
- **双人 revision**：`"revisions": true` 并运行 v0.5 SQL 后，调整走服务端 revision CAS；两人同时改同一天时后到者收到版本冲突，不会静默覆盖；撤销写独立 revision，历史可审计。
- **记忆**：偏好 / 事实 / 硬约束，可启用、停用、删除；支持共享 / 私人、已确认 / 推断、过期时间。私人记忆不同步给另一台手机。
- **锁定由房主决定**：「锁定」页按天列出全部安排，房主可逐项切换「已锁定 / 可共同修改」，可撤销；设置随房间同步给另一半，锁定后两人和 AI 都不能改。原信息确实写错时，房主可在对话里发起事实纠错，模型用 `unlock:true` 生成方案，应用后自动解锁该项。
- **订单邮件锁定**：把 Agoda / 航司 / 高速巴士确认邮件粘进对话，本机规则先识别航班号、酒店和日期，给出「锁定这几项」提案；确认后生效。识别本身在浏览器完成，但**启用云端管家时，粘贴的整段文字会作为对话发给 DeepSeek**；护照号、银行卡等敏感信息请先删掉或打码。
- **订单与应急**：贴士页显示订单状态（已确认 / 延误 / 取消 / 替代待定等），并提供航班、JR、住宿、证件医疗的应急流程。
- **安全边界**：默认只锁**已订/已购**——航班、酒店入住退房、门票、已买票的交通；未购票的城际/地面交通（如 12/26 羽田→河口湖）可以用 `update_transport` 改方式、改时间。哪些锁死由房主在「锁定」页最终决定。AI 不能直接执行，必须经用户确认。联网工具只读公开网页，不能下单、付款、发邮件或改机票；未拿到本次工具证据的来源仍标“未联网核实”。

### 开启 v0.5 revision（双人协作）

在 Supabase SQL Editor 运行 `supabase/migrations/2026-12-09-v0.5-revisions.sql`，然后在 `data/sync.json` 增加：

```json
{
  "url": "https://你的项目.supabase.co",
  "anonKey": "sb_publishable_...",
  "revisions": true
}
```

重新构建部署后，行程调整改走 `trip_commit / trip_revisions / trip_undo`；未开启时继续用旧的 `itinerary_patch`，旧房间不受影响。
DeepSeek 模式再增加 `"agent": true`，并在 Supabase Secrets 配置 `DEEPSEEK_API_KEY`。完整步骤与需要用户提供的内容见 `docs/v0.5落地说明.md`。

### 部署工具循环、官方链接、记账草稿与清单修改（v0.6.3–v0.6.8）

网页部分随 `web/` 部署到 Vercel 即可；**工具循环、`official_links` 兜底、`expense_drafts` 记账草稿和 `checklist_ops` 清单修改在 Edge Function 里，必须重新部署 `agent` 函数才生效**：

```bash
npx supabase functions deploy agent --no-verify-jwt --use-api
```

函数沿用同一个 `DEEPSEEK_API_KEY`（Search / Fetch 与 Chat 共用官方 Key，按成功请求计费）。可选配置：

```bash
npx supabase secrets set AGENT_TOOLS=1                      # 0 = 关闭联网工具
npx supabase secrets set AGENT_MAX_ROUNDS=4                 # 1–6
npx supabase secrets set AGENT_MAX_TOOL_CALLS=12            # 1–20
npx supabase secrets set AGENT_TOOL_TIMEOUT_MS=30000        # 单次工具 5–45 秒
npx supabase secrets set AGENT_LOOP_DEADLINE_MS=90000       # 整轮 15–120 秒
```

工具失败、额度用尽或 DeepSeek 不支持工具调用时，函数会退回单次无工具回答，不会让对话直接报错。部署后用 `docs/部署.md` 的验收问题测试，并确认回答下方出现「本次查了什么」。

## 目录

```
data/itinerary.json     行程主数据（唯一事实来源，含稳定 uid / legacyId）
data/id_mapping.json    旧 dNN-xx → 稳定 act_ ID 映射
data/places.json        27 个地点经纬度（OSM Nominatim，2 个人工估算）
data/guide.json         贴士、清单、雨天备选
data/sync.json          可选：Supabase URL + anon key + revisions/agent 开关
scripts/geocode.py      地理编码（缓存到 data/）
scripts/analyze_route.py 回头路分析 → analysis/
scripts/build_site.py   注入数据 → web/index.html
templates/template.html 页面模板（改样式/交互改这里）
web/index.html          生成物，Netlify 发布目录
web/_headers            Netlify 响应头（禁止收录）
netlify.toml            Netlify 发布配置（publish=web）
supabase/schema.sql     同步用表、RPC、权限、agent_runs（SQL Editor 运行）
supabase/migrations/2026-12-09-v0.5-revisions.sql  revision 表 + CAS 提交 / 撤销 RPC
supabase/functions/agent/index.ts  DeepSeek 代理 Edge Function（Key 只在服务端）
supabase/functions/agent/harness.mjs  工具定义、SSRF 防护、工具循环、证据 / 引用校验（纯 JS，可脱离 Deno 测试）
scripts/migrate_stable_ids.py     行程项稳定 ID 迁移（可重复执行）
scripts/prepare_agent_data.py     把 V3 数据升级为 V3.5 底座（住宿 / ID / bookings）
scripts/package.py      打包源码 zip 与 website zip → ../交付/
scripts/test_money.js   账本纯函数单测
scripts/test_ui.js      hash / 记账 / 删除撤销 / 结算 / 离线回归
scripts/test_sync.js    双 Chrome profile + mock Supabase 的同步联调（含记忆 / 调整）
scripts/test_copilot.js CDP 真浏览器：AI 对话、patch 校验、跨日 / 订单 / 范围 / 私人记忆 / 安全 Markdown / 本地问答 / 锁定与邮件识别（68 项）
scripts/test_agent_server.js Edge Function 服务端校验单测（26 项，Deno / Node 22+ 打桩）
scripts/test_agent_harness.mjs 工具循环单测（22 项：SSRF、参数校验、证据编号、轮数 / 调用上限、引用降级；Node 16+）
analysis/route_analysis.md  路线分析报告
docs/                   需求、对话、决策、同步设置、部署
```

## 迭代流程

```bash
# 1. 修改 data/itinerary.json 或 data/guide.json
# 2. 重新计算与生成
python scripts/analyze_route.py
python scripts/build_site.py
# 3. 测试（改账本逻辑时）
node scripts/test_money.js
node scripts/test_ui.js
node scripts/test_sync.js    # 需要本机 Chrome 和 8765 预览服务；只连本地 mock，不连真实 Supabase
node scripts/test_copilot.js # 需要同一个 8765 预览服务；真浏览器跑 AI / patch / 记忆
node --experimental-strip-types scripts/test_agent_server.js  # 无需浏览器，校验 Edge Function 的 proposal 校验器（需 Node 22+）
node scripts/test_agent_harness.mjs  # 无需 Deno / 网络，校验工具循环、SSRF、证据与引用
# 4. 记录 + 提交
#    更新 CHANGELOG.md、docs/需求记录.md、docs/对话记录.md
git add -A && git commit -m "feat: ..."
```

版本号在 `data/itinerary.json` 的 `meta.version`，遵循语义化版本；每个可用节点打 tag（当前 `v0.10.0`）。

账本数据存在手机浏览器 `localStorage`（`jp2026.money.v1`）；行程调整在 `jp2026.overlay.v1`，记忆在 `jp2026.memories.v1`，AI 对话在 `jp2026.agent.chat.v1`，房主的锁定覆盖在 `jp2026.locks.v1`。未配置同步也能完整使用；配置方法与故障排查见 `docs/同步设置.md`。换手机或清缓存前，先在「花销 → 设置 → 导出 JSON」备份。

## 数据与免责

- 坐标 © OpenStreetMap contributors，ODbL 许可。
- 价格为 2026 年参考值，航班时刻、门票、休馆日以官方为准。
- 本页是私人行程工具，未放入护照、银行流水等签证材料。

## 已知待确认

- 小樽宏乐园确认单写 12/24 起 1 晚、11:00 退房，但行程当前按 2 晚（12/24–12/26）排；需确认 12/25 住哪里
- UO857 成田航站楼
- 12/26 新宿→河口湖巴士已订（12:45 → 14:49，01C/01D，¥4,400）；12/28 河口湖→新宿巴士是否已订仍需确认
- 迪士尼 1/1、1/2 指定日期票
- 1/3 04:45 出租车
- 云端同步代码已完成，本机用两个 Chrome profile + mock RPC 跑通 12 项联调（建房、加入、双向记账、删除墓碑、离线补传、错误房间码）；尚未在你的 Supabase 项目上做两台真机联调，配置后按 `docs/同步设置.md` 的验收清单走一遍
