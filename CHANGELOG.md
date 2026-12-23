# Changelog

## v0.20.0 — 2026-12-23（富士山能见度入口：fuji-san.info）

- 行程页 12/26–12/28（河口湖 / 富士山相关日）提示区新增「🗻 富士山能见度预报 · fuji-san.info」入口；「贴士」页天气卡下方增加同一入口。
- 说明：选「河口湖」，看「從北方向看到的景色」上午 / 下午指数（1–10，越大越可能看到；每天约 16:00 更新），点击打开 `https://fuji-san.info/zh-tw/index.html`。
- 版本升至 `0.20.0`；构建与 3 个白名单测试通过，两份 HTML 一致；2026-12-23 经用户确认后已部署生产（部署 ID `dpl_4u4WAQmfXvkUotEfw6sRcRBBs9gN`，线上 `version.json` = `0.20.0`，`index.html` SHA-256 `0d8aa056…` 与本地一致）。

## v0.19.0 — 2026-12-23（共享房间两人共同编辑：取消房主独占修改限制）

- 共享房间中王嘉琪（m1）与梁玥（m2）权限相同：两人都可以修改 / 删除 / 排序锁定安排、切换「已锁定 / 可共同修改」开关、在事实纠错时解锁；`canEditAll()` 统一返回 true，不再检查 `isRoomOwner()`。
- 锁定保留为「重要预订」标记：编辑/删除锁定项时仍会弹一次确认并自动解除锁定；修改照旧走 `trip_commit` revision CAS、离线队列与 5 秒轮询同步。
- 锁定页文案改为「两人都可以修改」；`LOCKS.owner` 保留为房主记录标签。版本升至 `0.19.0`；白名单测试 3/3 通过，两份 HTML 一致。
- 部署状态：2026-12-23 经用户确认后已部署生产 `https://jp2026-wjq-7f3a.vercel.app`（部署 ID `dpl_9W3AsYyNEB85bdMi7mhL2UPbH7Fw`；`version.json` 与页脚为 `0.19.0`，线上 `index.html` SHA-256 `bb76a1e5…` 与本地一致）。同日按用户确认关闭 Vercel 项目 `ssoProtection`（预览链接现在可匿名访问，已验证最新预览 200）。
- 发布流程（主机侧，2026-12-23）：取消发布上线的 WhatsApp 管理员审批——任务通过构建与白名单测试后自动发布生产（含自动应用新增 Supabase 迁移与 GitHub 推送）；`approve` 仅保留为幂等查询/重试入口。详见 `docs/审批说明.md`。

## v0.18.0 — 2026-12-18（行程编辑入口改为直接点击条目 · 预览待构建）

- 删除每日工具栏的「✎ 编辑行程」按钮、行程条目右侧的 `✎` 编辑提示及对应 `.tl-edit-cue` 样式和 `data-day-edit` 事件入口；页面不再显示铅笔样式行程编辑控件，也不新增常驻按钮排。
- 行程条目继续直接点击进入编辑（标题与条目主体均可点击，链接、勾选、折叠详情保持原交互）；编辑弹层保留「＋ 添加行程」、删除、上移/下移排序、跨日移动与全部字段修改，继续走既有手动 patch / revision / 离线队列 / 多人同步管线。
- 保留版本徽标与 `version.json` 注入、AI 入口关闭开关、12/24 取消小樽运河夜景、12/25 时间表、历史 / 恢复与多人同步逻辑；`data/itinerary.json` 仅将 `meta.version` 升至 `0.18.0`。
- 验证状态：本环境无 Bash，未执行构建、白名单测试或截图预览，未手动修改 `web/index.html` / `日本行程-2026.html`；待执行器运行 `python scripts/analyze_route.py && python scripts/build_site.py` 与 `test_money.js` / `test_agent_server.js` / `test_agent_harness.mjs` 并生成预览。未 Commit / Push / Deploy。

## v0.17.0 — 2026-12-18（UI 设计系统整体升级 · 预览待构建）

- 设计令牌：按给定设计系统写入 `--color-primary #284A60`、`--color-primary-light #E8EFF4`、`--color-accent #B85C49`、`--color-bg #F6F7F5`、`--color-surface #FFFFFF`、`--color-text #26333D`、`--color-text-secondary #64748B`、`--color-border #E5E9ED`、成功/警告/危险色、`--radius-sm/md/lg/xl`、`--space-xs…xl`、`--shadow-card`、Inter 字体栈；旧变量全部保留为别名映射，暗色主题保留独立令牌。
- 组件统一：卡片圆角/阴影使用令牌；`.btn` 等操作按钮最小高度 44px、圆角 12px；标签、分段控件、底部导航激活态统一主色；时间线、弹层、输入框、编辑面板、历史/锁定控件、状态标签统一新令牌；旅行封面与花销主卡改为主色渐变 + 强调色光晕；地图路线/聚合点改为主色，日期路线色同步低饱和色板；`theme-color` 更新为 `#F6F7F5`。
- 未改页面结构、JS 业务逻辑、AI 关闭开关、手动增删改排序、版本号展示逻辑、多人同步与 12/24、12/25 行程数据；`data/itinerary.json` 仅 `meta.version` 升至 `0.17.0`。
- 验证状态：本环境无 Bash，未执行构建、白名单测试或截图预览，未手动修改 `web/index.html` / `日本行程-2026.html`；待执行器运行 `python scripts/analyze_route.py && python scripts/build_site.py` 与 `test_money.js` / `test_agent_server.js` / `test_agent_harness.mjs` 并生成预览。未 Commit / Push / Deploy。

## 未发布调整 — 2026-12-18（基于 v0.16.0：去姓名、版本号展示、暂停 AI 助手）

- 顶部标题：`12.24 — 01.03 · 11 天 · 王嘉琪` → `12.24 — 01.03 · 11 天`。
- 版本号：英雄区右上与页脚新增 `v__VERSION__` 徽标；`scripts/build_site.py` 从 `data/itinerary.json` 的 `meta.version` 读取并注入页面，同时生成 `web/version.json`，页面启动时按 `DATA.itinerary.meta.version` 动态刷新，避免硬编码不一致。版本仍为 `0.16.0`。
- 暂停 AI：新增 `scripts/build_site.py` 的 `AI_ENABLED = False` 构建开关；关闭时隐藏 `#quickAgent` / `#aiFab`、不渲染每日「让行程管家调整」按钮，`openCopilot` / `sendAgent` / `copyAgentContext` / `agentEndpoint` / `callAgentAPI` 均加守卫，不请求 `/functions/v1/agent`，构建结果也不注入 `agent` / `agentUrl` 配置；代码保留，改开关为 `True` 重新构建即可恢复。
- 保留行程数据（12/25 时间表、取消第一晚小樽运河夜景）、手动增删改排序、地图与多人同步逻辑；未改 `data/itinerary.json`。
- 验证状态：本环境无 Bash，未执行构建与白名单测试，未手动修改生成 HTML；待执行器运行 `python scripts/analyze_route.py && python scripts/build_site.py` 与 `test_money.js` / `test_agent_server.js` / `test_agent_harness.mjs`。

## v0.16.0 — 2026-12-18（12/25 行程整合 + 手动行程编辑 + 多人共享历史恢复）

### 已有成果整合（分支缺失说明）
- 当前工作区是浅克隆，仅含 `preview/winter-atlas` 的 v0.15.0 提交；请求中提到的 `agent/WA-24705cc9e767`、`agent/WA-2317e3fe7b98`、`agent/WA-454a0b4863bf` 分支/提交不在本地对象库中，无法直接 merge。以下三项按用户需求在当前主线重新落地并保持数据/代码/文档一致。
- 取消 12/24 第一晚「（可选）小樽运河夜景」：从 `data/itinerary.json` 删除该行程项，并把当天路线改为 `新千岁 → 朝里川温泉酒店`。

### 12/25 小樽时间表
- 重写 12/25：08:00 早餐 → 09:00 前往祝津 → 10:00 祝津展望台 → 10:45 小樽水族馆 → 12:30 青塚食堂午餐 → 14:00 天狗山缆车 → 16:00 小樽运河 + 堺町通り → 18:00 回朝里川温泉（旅馆晚餐 / 泡汤）。
- 新增 4 个地点（祝津展望台 / 小樽水族馆 / 青塚食堂 / 天狗山缆车）到 `data/places.json`、`scripts/geocode.py` 与页面短标签；坐标为人工估算并标注待核对。
- 更新 12/25 当日提示；保留稳定 `act_` ID 机制，新项使用独立 uid。

### 行程页手动增删改与排序
- 每日行程新增「＋ 添加行程」「历史 / 恢复」入口；每条行程有「上移 / 下移 / 编辑 / 删除」。
- 编辑弹层支持修改日期、时间、标题、说明、交通备注（`transit`）与图标；支持跨日移动（`move_activity` + `replace`）与当天顺序调整（新增 `reorder` op，当天保留手动顺序）。
- 所有手动修改复用既有 patch / revision 管线与锁定规则：锁定项仅房主可确认解锁后修改；删除至少保留当天一条；新增 / 修改 / 删除 / 排序都会生成可撤销 revision。
- 离线或网络失败时写入本机待同步队列（`jp2026.itinerary.queue.v1`）并在页面上暂存显示；联网后自动按顺序重试。云端 `trip_revisions` 仍是共享权威来源，`localStorage` 只作离线缓存与队列。
- 乐观并发：所有手动提交都带 `expected_revision` 走 `trip_commit` CAS；冲突返回 `REVISION_CONFLICT` 时不覆盖对方，把本机修改保留为「冲突待处理」，可在历史里基于最新行程重试或放弃。
- 实时与重连：轮询间隔 12s → 5s，保留 `online` / 回到前台立即同步与失败退避重试；断线后自动补传待同步队列。

### 修改历史与恢复
- 「历史 / 恢复」面板显示每条修改的版本号、标题、修改者（m1/m2 当前称呼）、修改时间、操作类型、生效 / 已撤销 / 待同步 / 冲突状态；可逐条撤销或恢复到此版本。
- 「恢复原始行程」会撤销当前全部调整；处于共享房间时强制二次确认，并明确提示会覆盖共享行程、放弃本机未同步修改。
- 新增 `supabase/migrations/2026-12-18-v0.16-itinerary-collab.sql`：`trip_restore` 原子恢复 RPC（未运行迁移时客户端降级为逐条 `trip_undo`，仍走 CAS）。
- 安全：`scripts/build_site.py` 在构建时拒绝 `sb_secret_` / `service_role` JWT，避免管理密钥被打进前端；页面仍只使用 publishable/anon key + 房间码 RPC，表对 anon 无直接权限。

### 验证与部署状态
- 本次交付只修改源码、数据、迁移与文档；未在本环境执行构建、自动测试、真实 Supabase 迁移或双浏览器同步测试（Bash/执行器不可用）→ 相关功能尚未上线，生产网址 `https://jp2026-wjq-7f3a.vercel.app` 未改动。
- 待执行：`python scripts/analyze_route.py && python scripts/build_site.py`；按 `docs/同步设置.md` 运行 v0.16 迁移；再用两台设备验收双向编辑、冲突、离线补传、历史恢复。
- **后续执行（2026-12-18）**：Worker 已执行构建与 3 个白名单测试（PASSED，双 HTML 一致）；经管理员 WhatsApp 确认后发布生产（版本 `0.16.0`，`index.html` SHA-256 `232b271c…`）；`supabase/migrations/2026-12-18-v0.16-itinerary-collab.sql` 已应用到生产 Supabase 项目 `sulfmudodvkhafadarcz`，`trip_restore` 已存在并完成回滚事务测试；v0.16 改动已合并回 `preview/winter-atlas`。双设备同步仍待真机验收。

## 生产发布记录 — 2026-12-18（v0.16.0，任务 WA-bd66b55ef641）

- 用户确认保持整合版 12/25 时间表（12:30 青塚食堂 / 14:00 天狗山 / 16:00 运河）不动，按最新预览发布。
- 首次手动发布部署 ID `dpl_3Mj43SDbVvQ2BmXxycGBHoSmcmQP`；随后 WhatsApp 自动审批实测通过，`WA-bd66b55ef641` 状态 `APPROVED`，部署 `dpl_3FpNFxECivRZhGXFhsbgSsPeQqJ7`；`https://jp2026-wjq-7f3a.vercel.app` 为 `0.16.0`，线上 `index.html` SHA-256 与预览一致（`232b271c59af86473767e85e7963d543653ea03f3596fa1451bb6679ca125ccc`），`version.json` 返回 `0.16.0`。
- 自动审批链路：Worker API `approve` → Executor 发布线程 → `publisher.py` 校验预览哈希 → Vercel production → 线上核验 → `PUBLISHED`；无需网页入口。
- Supabase 迁移已于 2026-12-18 应用并核验（`trip_restore` RPC 存在、`security definer`、anon 可执行，回滚事务测试通过）。
- 审批发布进一步自动化（R80 / D54）：批准后自动应用任务新增的 `supabase/migrations/*.sql`、发布 Vercel 并核验，再提交并推送 GitHub `preview/winter-atlas`（远端前进时推 `agent/<task>` 分支）；结果返回 `supabase_migrations` 与 `github` 字段。
- 已知：浏览器 / 双用户同步测试未执行；多人同步需两台设备同一房间码实测。审批方式与入口说明见 `docs/审批说明.md`。

## v0.15.1 — 2026-12-18（文档：总诉求与系统架构归档）

### 文档与归档
- 新增 `docs/诉求.md`（v1）：归档用户总诉求——云服务器 Claude Code + OpenClaw 网关，通过 WhatsApp 提需求、开发、验证、预览、确认发布并收到结果；含原则、AC1–AC7 验收标准与变更记录。
- 新增 `docs/系统架构.md`：记录用户 / 权限边界、systemd 服务、DeepSeek 认证方式、Worker v0.2 任务执行链路、预览 / 发布队列现状、2026-12-18 实测快照、已知差距与「分权 vs 合并」结论（建议保留 `agent-service` 与 `claude-dev` 分权）。
- 更新 `docs/需求记录.md`（R72、R73）、`docs/决策记录.md`（D50）、`docs/对话记录.md`（第 40 轮）、`README.md` 目录说明；新增 `docs/审批说明.md`（后续轮次）。

### 部署提示
- 无页面功能或数据变更；仅文档与版本号；后续 v0.16.0 已合并并发布。

## v0.15.0 — 2026-12-17（管家短答防截断 + 行程时间排序 + 默认全程）

### AI 行程管家：短答、少废话、防截断
- `reply_markdown` 收紧为默认 ≤180 字 / 4 行，只给结论 + 最多 3 条要点；方案改动交给预览 diff，不再整段复述。非体检 / 应急请求不再自动附带「行程体检」列表。
- 服务端对普通问题增加 380 字软上限（用户明确要求详细方案时放宽到 1200 字），并提示模型省略空字段，避免输出冗长。
- `AGENT_MAX_TOKENS` 默认从 3000 提高到 4096（上限 8192）；若模型输出因长度截断或 JSON 不完整，自动再请求一次“极简完整 JSON”，重试仍失败则给出明确提示且不执行半截方案。
- 新增文案去重：相邻重复句子或整段原样重复（如重复的“去程 / 回程”）自动合并。

### 行程顺序与展示
- 任何调整（`retime` / `replace` / `insert` / `move_activity`）应用后都按 `HH:MM` 稳定重排；读取旧 overlay patch 时也会重排，修复 10:45 排到 10:00 前面的问题。
- 行程简报、AI 上下文与页面共用同一份排序后的 `DAYS`，文字描述与界面顺序一致。

### 默认查看 / 修改全程
- 管家默认范围改为「全程」，移除「范围 / 当天 / 日期区间 / 剩余全程」选择器；要改某一天直接在消息里写日期（如「12/25 下午…」）。
- 状态快捷按钮会自动在消息前带上当前查看那天的日期；「帮我补交通」仍覆盖全量交通缺口。
- 服务端缺失 scope 时默认按 `full` 处理；提示词要求只改用户明确提到的那一天或直接相关的少数字段。

### 部署提示
- 网页部分重新构建部署 Vercel 即可生效。
- 短答 / 防截断 / 默认全程提示词与 `messages` 回传在 Edge Function，需重新部署：
  `npx supabase functions deploy agent --no-verify-jwt --use-api`

## v0.14.1 — 2026-12-12（机票/巴士对单 + 行李额度贴士）

### 航班对单（Trip.com 机票页）
- HB2882 12/24：香港 T2 **08:00 → 新千岁 13:50**（原 `dep` 缺失、`arr` 13:00）。D1 抵达改为 13:50，JR 14:45、出租车 16:00、入住 16:20。
- JL502 12/26：新千岁 D **08:50 → 羽田 T1 10:30**（原 10:25）。羽田→新宿改为 11:00 出发，仍赶得上 12:45 巴士。
- UO857 1/3：成田 T2 **08:15 → 香港 T1 12:40**（原到达时间缺失）；成田航站楼待确认项已解决。
- 三段 `flight-*` 订单的 `start/end`、`from/to`、来源同步；`meta.pending` 移除 UO857 航站楼。

### 12/28 巴士确认
- 富士急行订单：河口湖駅 **13:10 → バスタ新宿（南口）14:55**，座位 03C/03D，¥4,000，2 位成人；订单 3714333 / 受付 3525062。
- `bus-kawaguchiko` 从 `pending` 10:00–12:00 改为 `confirmed` 13:10–14:55；D5 午餐移到 11:30 河口湖站，14:55 抵达新宿、15:15 入住、16:00 逛街；`meta.pending` 移除 12/28 巴士。

### 行李额度贴士
- 新增「航班行李额度」贴士分类：HB2882 托运 1×20kg + 手提 7kg；JL502 托运 2×23kg + 手提 10kg；UO857 托运 1×20kg、手提无免费额度（仅 1 件 7kg 随身物品）。
- D1 / D3 / D11 当天提示各加一条对应行李额度；贴士不写入乘客姓名、护照或支付信息。

### 文档
- README / 需求记录 / 对话记录 / 决策记录 / TEST_REPORT / MAP_DESIGN 同步；版本 `0.14.1`。

## v0.14.0-preview.1 — 2026-12-11（冬日浅色地图移动端优化 · 预览）

> 2026-12-11 已按用户授权部署到个人 Vercel 预览环境供手机测试；回滚方法见 `TEST_REPORT.md`。

### P0：在线底图状态与回退诊断
- 复核 iPhone D3 截图：左上角「离线示意图」是**切换按钮文案**，不是当前模式；截图时在线瓦片已加载成功（42 次 `tileload`、0 次失败、`MAP_MODE=tiles`）。
- 状态按钮改为明确的状态 + 动作：`在线底图`（绿点）/ `底图加载失败 · 重试`（红点）/ `离线 · 无网络`（灰点）/ `离线示意图`（手动切换）。
- 新增 `__atlasDebug()`：输出 `mode / provider / fallbackReason / tileOk / tileErrors / lastSuccessfulLoad`；回退原因区分 `offline-init / offline / tile-error / manual / no-leaflet`。
- 网络恢复时自动重试在线底图；瓦片连续失败 12 次才回退，避免个别瓦片失败就整图降级。

### P0：冬日浅色视觉
- 日本全境统一使用国土地理院 `pale` 瓦片（z5–18），叠加低饱和暖色滤镜（`saturate(.45) brightness(1.1) contrast(.88) sepia(.05)`），只作用于瓦片层，不影响路线、标记和文字。
- 路线改为富士紫 `#6355C7`，白色外描边（地面 9px / 5px，航班 7px / 3.5px 虚线），距离胶囊与聚合点同步换色。
- 保留 `© OpenStreetMap, 国土地理院` 署名与「底图 / 连线为行程示意」来源说明。

### P0：首屏地图扩大
- 路线页标题卡从 93.6px 压缩到 **48px**；隐藏重复的 `ROUTE` / `DAY xx GEO` 眉标；单日副标题去掉重复的「紫线为行程示意」。
- 390×844：单日地图顶部从 323.5px 提升到 **215px**，地图高度从 340px 增加到 **490px**；全程地图顶部 343.3px → **252px**，高度 430px → **523px**。
- 430×932：单日地图 540px、全程 578px；桌面 1280×900 保持原 640px 内容列，地图 522px。

### P0：碰撞与可读性
- 聚合点改为「地名 + ×数量」：`小樽 ×3`、`东京·河口湖 ×4`；数量用 `×` 明确表示地点数，不再与到访序号混淆。
- 聚合半径按 zoom 调整（z<7 为 90，其余 44）：全国视图下东京与河口湖自动合并为一个胶囊，点开后再拆分，避免两个宽胶囊互相压住。
- 聚合地名按行程顺序列出最多两个区域，例如 `小樽·新千岁 ×2`，不再出现孤立数字。
- 地名标签统一放到图钉上方，并在 `zoomend / moveend` 后做屏幕矩形碰撞隐藏；单日距离胶囊最多保留「航班 + 最长一段地面」。
- 真实浏览器测试：11 天 + 全程 + 北海道/富士山/东京快捷视图，距离胶囊碰撞 **0**，最终画面标签碰撞 **0**。

### 兼容与边界
- 仍为单文件页面，Leaflet 1.9.4 / markercluster 1.5.3 内联，无新增外部 JS / CSS；只有瓦片联网。
- 行程与预订数据未改（`data/itinerary.json` 仅 `meta.version` 变更）。
- Safari / PWA 未在真机验证；`safaridriver` 会话被系统拒绝（远程自动化未开启）。详见 `TEST_REPORT.md`。
- 预览分支 `preview/winter-atlas`；已按用户授权部署到个人 Vercel 预览环境，生产稳定版回滚点为 `v0.13.0`。

## v0.13.0 — 2026-12-11（地图只显示日本境内 + 区域视图）

### 路线地图
- 全程与单日地图都移除香港节点和香港往返航段；D1 从新千岁开始，D11 到成田结束，香港往返只保留在每日行程。
- 全程地图只保留日本境内 8 个城市级停靠点，标题改为「日本境内路线」，副标题注明「仅日本境内」；停靠点清单同步为 8 站。
- 参考 Travel Atlas 的全程 / 区域 / 每日分层，全程图新增「全日本 / 北海道 / 富士山 / 东京」快捷定位：只移动视窗，不改变路线、停靠点或数据。
- 区域快捷定位仅在在线真实底图的全程视图显示；单日图和离线示意图隐藏，切换视图后回到「全日本」。
- 单日副标题去掉「香港 →」「→ 香港」，地图语境只描述日本境内段；每日行程页仍保留完整跨境标题。

### 兼容与边界
- 仍为单文件页面，Leaflet 与瓦片逻辑不变；断网 / 瓦片失败继续回退 SVG 示意图。
- 版本 0.13.0；纯前端与数据变更，不需要重部署 Supabase `agent`。

## v0.12.0 — 2026-12-11（真实日本地图底图 + 聚合点）

### 路线地图
- 路线页从自绘 SVG 换成 **Leaflet 1.9.4 真实底图**：日本境内低倍用国土地理院标准地图（地形），高倍用淡色地图（路线更醒目）；香港等日本境外区域用 OpenStreetMap 兜底。放大后是清晰瓦片，不再放大模糊的 SVG。
- 所有停靠点仍按真实经纬度落点，路线按到访顺序连接；航班段保持虚线并加白色描边，地面段用当天颜色的实线，方向箭头、距离 / 时间胶囊保留。
- 全国尺度下东京圈 / 小樽圈使用 **Leaflet.markercluster 聚合点**：聚合圆点显示数量，点一下放大或展开；单日地图保留当天全部停靠点，缩放后自动拆成独立编号点。
- 地图缩放 / 拖动交给 Leaflet：双指缩放、拖动、`＋ / − / ↺` 按钮均可用；全国 / 单日切换时自动 fitBounds，并给右侧缩放按钮留出安全边距。
- 离线、断网或连续瓦片失败自动回退到 v0.11 的内置 SVG 示意图；左上角「在线地图 / 离线示意图」可手动切换，页面不会因为地图不可用而空白。

### 兼容与边界
- Leaflet 与 markercluster 均内联进单文件页面，不新增外部 JS / CSS 依赖；只有地图瓦片按需在线加载，并保留 OSM / 国土地理院署名。
- 路线是地点之间的连线，不是逐路口导航；每个停靠点弹窗和清单仍提供 Google Maps 入口。
- 版本 0.12.0；纯前端与数据变更，不需要重部署 Supabase `agent`。

## v0.11.0 — 2026-12-11（真实地理地图作为唯一路线视图，可缩放）

### 路线页重做
- 删除竖向 S 形动线：它只是行程清单的另一种排法，和真实方位分成两张图反而让用户要在两个视图之间切换。
- 路线页只剩一张**真实经纬度地图**，始终可见；全程与单日共用同一张图，不再折叠、不再有第二套动线。
- 全程改为城市级概览（香港、新千岁、小樽、羽田、新宿、河口湖、成田、香港），只画过夜 / 起降节点；东京市内细节放到单日地图，避免全国尺度下挤成一团。
- 单日保留当天全部停靠点，按真实经纬度投影；只对过近的点做最小避让，酒店往返画成闭环，重复的起终点用轻微偏移 + 编号区分。
- 每段路线仍标箭头、交通方式、距离 / 时间；航段虚线，地面段实线；距离胶囊只放在确实放得下的位置，宁可少标也不叠字。
- 地名标签按碰撞评分放到点周围，带引导线；重复地点只保留一次地名，编号仍完整。

### 缩放 / 拖动
- 支持双指捏合、单指拖动、桌面端 `Ctrl/⌘ + 滚轮`、双击放大，以及常驻 `＋ / − / ↺` 按钮。
- 关键修正：放大时**只拉开地点之间的距离，图标和文字保持原大小**（反向缩放），所以东京圈、小樽圈里挨得很近的点会逐渐分开，而不会因为图标一起变大继续互相遮挡。
- 路线线宽、虚线间隔在缩放时保持屏幕像素不变；缩小到 1× 自动复位并恢复页面纵向滚动。
- 默认 1× 时地图允许页面上下滚动；放大后切换为地图拖动模式，避免在手机上被地图“锁住”页面。

### 测试与部署
- `python scripts/analyze_route.py && python scripts/build_site.py` 重新生成；内联脚本 `node --check` 通过。
- 无头 Chrome 检查全程与 D1/D3/D4/D11：路线非空、无 `undefined`、缩放后图标不放大且点位分离；全程 10 个城市级节点，单日保留全部停靠点。
- 纯前端与数据变更，只需重部署 Vercel；Supabase `agent` 无改动。

## v0.10.0 — 2026-12-11（路线改成按天动线图）

### 路线页：先看动线，再看真实方位
- 「路线」页签改为「动线 / 分析」两段；默认是新的**按天动线图**，不再一上来就是地理投影小图。
- 新增全程 12 站动线：香港 → 新千岁 → 小樽 → 新千岁 → 羽田 → 新宿 → 河口湖 → 新宿 → 筑地 → 迪士尼 → 成田 → 香港。
- 每天一张单日动线：D1 从香港出发、D11 回到香港；D2/D4/D9/D10 等往返酒店也画成闭环，起点终点一目了然。
- 动线采用竖向 S 形：数字 = 到访顺序，箭头 = 前进方向，颜色 = 日期；船段用虚线，地面段用实线。
- 每段线上直接标交通方式、距离和大致时间（如 `🚌 115 km · 2h4`、`✈️ JL502 · 1h35`）；航段只用机票起降时间，不用地面接驳分钟数。
- 真实方位地图收进「真实方位地图」折叠区，保留经纬度投影、路线、编号和比例尺；去掉容易压住地名的英文区域标签，重复的起终点地名只保留一次。
- 停靠点清单同步改为「时间 + 活动 + Google Maps」，全程显示 D1/D3…，单日显示本日全部停靠点。

### 数据匹配
- 地点按 `PLACES.name` / 短名 / 酒店名生成别名，按行程项顺序逐项匹配；同一天重复出现的酒店（早上出发、晚上回房）用游标推进，不会重复用同一个行程项。
- 从酒店出发的第一站固定匹配当天第一项（早餐/退房），避免把“回酒店”匹配成“从酒店出发”。
- 交通方式优先读行程项与订单：航班号 / 机票起降时间、巴士订单、JR / 出租车 / 步行关键词；距离优先用 `analysis/route_analysis.json` 的 ANA 腿，缺失时用经纬度球面距离。
- 时间优先用订单起止（如巴士 12:45–14:49 = 2h4），其次 ANA 腿，再用文案中的“约 X 分钟”；过滤“提前 2 小时”“预留 45–60 分钟”等缓冲时间，避免把建议提前量当车程。

### 测试与部署
- `python scripts/analyze_route.py && python scripts/build_site.py` 重新生成；内联脚本 `node --check` 通过。
- 无头 Chrome 逐日渲染检查 11 天：全程 12 站、D1 5 站（含香港出发）、D3 6 站、D11 3 站（含回香港）；没有 `undefined`、空白路线或重叠到无法阅读的标签。
- 纯前端与数据变更，只需重部署 Vercel；Supabase `agent` 无改动。

## v0.9.1 — 2026-12-11（行程卡去贴纸 + 机酒订单折叠进清单）

### 12/26 仍显示「待确认 → 待确认」的修复
- 根因不在订单：`bookings.flight-jl502` 上一版已改成 08:50–10:25，但页面顶部机票卡优先读 `flights` 数组，数组里的 JL502 仍是旧值 `dep/arr:"待确认"`。
- 同步 `flights` 里的 JL502 为 **08:50 起飞 / 10:25 到达**，备注改为“以机票为准”；`meta.pending` 删除已解决的“JL502 实际起降时间”，顶部「出发前优先确认」从 5 项降为 4 项。

### 每日行程：顶部减负，详情折叠进清单
- 删除日头右侧的城市贴纸，标题、日期、城市保留；日头由三列改两列，长标题有更多宽度。
- 删除日头下方常驻的酒店大卡和机票/巴士/门票订单卡；这些信息不再堆在行程清单之前。
- 航班、巴士、门票、酒店改为 `<details>` 折叠卡，挂在对应的行程项下面：点一下展开完整信息，再点收起。
- 折叠标题始终显性显示关键信息：起飞/到达时间、航班号或订单名、状态、`📍 地图`；展开后显示航线/上下车点、订单号、来源、备注、机场与酒店地图。
- 酒店详情挂在「入住」项；当天没有入住项时，在时间线末尾保留一条紧凑的住宿行，避免住宿信息消失。
- 关键行程项增加 `booking_id`（12/24 航班、宏乐园、JL502、富士急行巴士、HAOSTAY、12/28 巴士、VIA INN、Ginnan、两张迪士尼票、UO857），页面按 ID 精确匹配；旧数据仍可按航班号、巴士 `A → B`、地点回退匹配。
- 巴士回退匹配收紧为“订单标题两端地名都在行程项标题里”，避免「巴士站 → 酒店」接驳项重复抢到当天的长途巴士订单。
- `BOOKING_STATUS_TEXT` 补充 `planned → 计划中`，Ginnan 不再显示英文 `planned`。

### 测试与部署
- `python scripts/build_site.py` 重新生成；内联脚本 `node --check` 通过。
- 无头 Chrome 逐日渲染检查：11 天均无「待确认 → 待确认」「待确认 起飞/到达」「undefined」；12/26 显示 08:50 起飞 · 10:25 到达，巴士与酒店各只出现一次。
- 纯网页与数据变更，只需重部署 Vercel；Supabase `agent` 无改动。

## v0.9.0 — 2026-12-11（滚动对话摘要 + 12/26 机票与巴士更正）

### 管家：滚动摘要，回答更短
- 服务端新增 `conversation_summary` 字段：每轮让模型用不超过 120 字概括对话主题、已确认结论和未决事项，客户端存 `jp2026.agent.summary.v1`，下一轮随请求回传。
- 只回放最近 8 条消息的限制不变，但更早的对话通过摘要延续，不再“聊过就忘”；不需要额外模型调用。
- 提示词新增手机阅读约束：`reply_markdown` 默认不超过约 350 字 / 8 行，先结论后 2–3 条理由，不写长导语、不复述整段行程；用户明确要详细方案时才展开。回答长度上限没有提高。

### 12/26 行程按实际机票与巴士更正
- JL502 改为 **08:50 起飞 / 10:25 到达羽田**（用户提供机票 + 航班计划），订单 `flight-jl502` 状态改为 `confirmed`。
- 小樽清晨整体前移：06:00 早餐/退房、06:20 出租车、06:45 JR，07:45 左右到新千岁；退房项解除锁定（仍受酒店订单锁定约束）。
- 新增 12:00 バスタ新宿取票/午餐、**12:45 富士急行高速巴士 新宿 → 河口湖 14:49**（座位 01C/01D，订单 3720974，受付 3531559，¥4,400），并写入订单 `bus-shinjuku-kawaguchiko`（已购，锁定）。
- 删除原“羽田→河口湖高速巴士”假设，改为 10:45 羽田 → 新宿站（京急 + JR，约 50 分钟）；14:55 巴士站 → HAOSTAY，15:15 入住。
- 12/26 标题改为「小樽 → 新千岁 ✈ 羽田 → 新宿 → 河口湖」，路线加入新宿站。
- 宏乐园确认单写“12/24 起 1 晚、11:00 退房”，与当前 2 晚（12/24–12/26）不一致；已在酒店备注和订单备注标出，待确认 12/25 住宿，未擅自改动住宿天数。

### 测试与部署
- 内联脚本 `node --check`、`deno check` 通过；服务端 26/26、账本 36/36、工具 26/26。
- 服务端（摘要字段 + 提示词）与网页都有变更，需要重部署 Supabase `agent` 和 Vercel。

## v0.8.0 — 2026-12-11（房主事实纠错：解锁并更正锁定机票/订单）

### 背景
- JL502 的起飞时间在行程里写成 10:00，实际机票是 08:50；但该活动与订单都处于锁定状态，管家按旧规则只能回答不能改，用户明确要求“让我可以做出修改”。

### 管家：事实纠错方案
- 新增房主专属的 `unlock:true` 操作标记：锁定活动可用 `retime` / `move_activity` / `replace` / `update_transport` 更正，锁定订单可用新增的 `update_booking` 更正起止时间。
- 服务端 `validateOp` 只在 `context.locks.can_override=true`（房主）时接受 `unlock`；非房主带 `unlock` 仍整案拒绝，锁定保护不变。
- 新增 `update_booking` 校验：必须引用已知 `booking_id`，时间必须是 `HH:MM`，状态必须在白名单内，至少有一项实际变化，订单日期必须在所选 scope 内。
- 客户端 `applyPatchToDays` 同步支持 `update_booking` 与 `unlock`；预览会提示“这个方案会同时解锁 N 项锁定安排（仅房主可应用）”；点应用成功后自动把对应项解锁，无需再去锁定页手动操作。
- `effectiveBookings()`、`diffPatch()`、撤销 `inverseOpsFor()` 都支持订单时间更正；撤销会恢复原起止时间（锁定状态保持已解锁，可在锁定页重新锁定）。
- 管家上下文新增 `locks.owner / member_id / can_override`；提示词新增「事实纠错」规则：用户说“按这个改 / 应用 / 帮我改”必须输出 `mode=plan` 且 `proposal` 非 null，用户提供的机票时间可用 `source:"user"`，不再以“未联网核实”为理由拒绝更正。

### 服务端提示词
- 写入规则 2 改为“锁定项默认不能改，唯一例外是房主事实纠错”。
- 新增 `update_booking` op 说明与事实纠错章节，要求在同一方案里同时更正订单与每日行程，避免两处时间不一致。

### 测试与部署
- `scripts/test_agent_server.js` 增至 26 项：锁定订单拒绝、房主纠错通过并保留 `unlock`、未锁定订单直接更正、空修改 / 未知订单拒绝、锁定活动房主纠错、非房主带 `unlock` 仍拒绝。
- 服务端 26/26、账本 36/36、工具 26/26；内联脚本 `node --check` 通过；`deno check` 通过。
- 需要重新部署 Supabase `agent` 函数（服务端校验与提示词有变更）与 Vercel 静态站。

## v0.7.1 — 2026-12-11（封面再放大 + 底部菜单栏贴底）

### 顶部封面继续放大
- hero 卡片从约 181px 增至约 222px：内边距 12 → 14px，标题下新增 `雪国 · 富士 · 都市` 副标，日期/倒计时与路线条的间距、字号同步放大。
- 路线条城市名 10 → 11px、日期 7.5 → 8px；快捷按钮内边距 7 → 9px、字号 10 → 10.5px，点击区域更高。
- 390×844 实测行程卡片从 y≈277 移到 y≈318，行程仍占约 62%；封面成为更明确的第一视觉。

### 底部菜单栏固定贴底
- tabbar 从悬浮胶囊（左右 12px、底部 12px、440px 上限、圆角 999px）改为**左右贴边、底部贴底**的整条导航：无圆角、顶部 1px 分隔线、向上投影、`env(safe-area-inset-bottom)` 内边距。
- 内容区仍保留 104px 底部留白；菜单栏不再悬在行程内容中间，行程从栏上方滚过时会被整条不透明背景遮住，不会从缝隙里露出来。
- 桌面端同步取消 440px 宽度限制，导航内容在 680px 内居中。

### 测试与部署
- 内联脚本 `node --check` 通过；账本 36/36、工具 26/26 无回归。
- CDP 390×844 / 320×680 截图核对；tabbar 实测 `left=0 / right=390 / bottom=844`。
- 纯网页变更，重新部署 Vercel；不需要重部署 Edge Function 或跑 SQL。

## v0.7.0 — 2026-12-11（顶部重新设计为更大的旅行封面）

### 顶部：深青蓝封面放大，快捷入口并入
- hero 卡片高度由约 121px 增加到约 181px（390 宽），成为首屏真正的主视觉；渐变改为 `#123541 → #1B4859 → #2A6478`，右上角加入暖色光晕，右下角加入低透明度雪山线稿（内联 SVG，无外部资源）。
- 标题放大到 26px（桌面 32px），恢复三段式分隔：`北海道 · 富士山 · 东京`。
- 日期与倒计时合并为一行：左侧 `12.24 — 01.03 · 11 天 · 王嘉琪`，右侧白色倒计时胶囊。
- 新增路线条：`12/24 小樽 → 12/26 河口湖 → 12/28 东京 → 01/03 回程`，用虚线和端点表示行程方向。
- 「问 AI / 快速记账 / 出发待办」从独立白卡移入封面底部，改为半透明玻璃按钮；少一层分割，视觉更整体。
- 移除右上角「冬」印章（标题放大后会被压住），装饰改由雪山与光晕承担。
- 「出发前优先确认」卡片圆角、内边距同步放大到 14px / 6px 12px。

### 版面：放大封面后仍保持约 2/3 行程
- 快捷入口并入封面、日期与倒计时合并、去掉独立快捷入口行的外边距，抵消了封面增高。
- 390×844 实测：hero 卡片 6→187，行程卡片从 y≈277 开始，可视高度约 **67%** 为行程，仍不低于 2/3。
- 320 宽实测无横向溢出：标题保持一行，倒计时自动换到第二行。

### 测试与部署
- 内联脚本 `node --check` 通过；账本 36/36、工具 26/26 无回归。
- CDP 390×844 / 320×680 截图核对；页脚与 `web/version.json` → 0.7.0。
- 仅网页与模板变更：重新构建并部署 Vercel；不需要重新部署 Edge Function，也不需要跑 SQL。

## v0.6.9 — 2026-12-11（去掉天数统计行 + 出发前确认可打勾并自动收起）

### 版面：移除「11 天 / 4 城 / 10 晚 / 4 酒店」统计行
- 删除 `#heroStats` 的 HTML、初始化计算和全部 CSS（含窄屏 / 桌面端媒体查询）。
- 顶部依次为 hero、三个快捷入口、出发前确认、日期条；390×844 实测行程卡片从 y≈245 开始，行程约占可视高度 **71%**，仍不低于 2/3。
- 确认项全部打勾后卡片自动收起，行程起点会再上移到 y≈213。

### 出发前优先确认：可逐项打勾，全部完成后隐藏
- 每一项改为复选框（`data-preconf`），选中后文字加删除线；标题右侧计数显示 `已完成/总数 项`。
- 状态存 `jp2026.preconfirm.v1`，按待确认项文本记录 `{done, at}`；刷新后保持。
- 加入房间后作为 `trip_records` 的 `kind=settings / rec_id=preconf` 同步；按每项 `at` 合并，两台手机勾不同项不会互相覆盖。
- 最后一项打勾时卡片 `hidden` 收起，并弹出「出发前确认已全部完成，这行先收起来了」+「撤销」；误勾可立即恢复。
- 以后 `data/itinerary.json` 的 `meta.pending` 新增待确认项时，没有勾选记录的新项会让卡片重新出现。

### 测试
- 内联脚本 `node --check` 通过；账本 36/36、工具 26/26 无回归。
- CDP 实测：5 项依次勾选时计数 `1/5 → 5/5`、最后一项后卡片隐藏；取消一项后重新显示 `4/5`；localStorage 持久化 5 条；远端较早记录不覆盖、较新记录覆盖；页面无 `#heroStats` 残留。
- `web/version.json` → 0.6.9。

### 部署
- 仅网页变更，重新构建并部署 Vercel；不需要重新部署 Edge Function，也不需要跑 SQL。

## v0.6.8 — 2026-12-11（行程占 2/3 首屏 + HKD 折算 + 清单增删改与管家修改）

### 版面：首屏约 2/3 用于行程
- 压缩顶部 hero：内边距、标题字号与行高、日期、倒计时、统计卡、快捷入口、「出发前优先确认」摘要和日期条全部收紧；桌面端仍保留 `min-width:680px` 的舒展样式。
- 390×844 实测：行程卡片从 y≈286 开始（原 y≈333），可视高度中约 **66%** 是行程；快捷入口与统计卡完整显示，无横向溢出。
- 日期条保持 sticky，滚动时仍可直接换天。

### 花销：日元总额下增加 HKD 小字
- 总览的大号数字仍是日元总额；下方新增一行浅色小字 `≈ HK$xx（按 1 HKD = ¥19.4）`。
- 汇率未设置（`MONEY.rates.HKD <= 0`）时显示「汇率未设置，无法折算 HKD」，不猜汇率。

### 出发清单：手动增删改 + 按项同步 + 管家提议
- **v3 存储**：`jp2026.checklist.v3`，每项带 `id / group / text / done / deleted / custom / updatedAt / updatedBy`；旧 v2 勾选自动迁移，新增种子项自动补齐，已有 tombstone 不会被重新加回。
- **手动操作**：新增「＋ 添加一项」表单（分组可自由输入或选已有分组）、每行「✎ 编辑」「× 删除」；删除保留 tombstone，支持 toast 撤销；「清空所有勾选」保留自定义项。
- **按项合并同步**：清单作为 `trip_records` 的 `kind=settings / rec_id=checklist` 记录同步；远端与本地按 `item.updatedAt` 逐项取新，避免一台手机勾选被另一台旧整表覆盖；删除同样按更新时间合并。
- **管家支持**：页面把当前清单（不含房间码）作为 `context.checklist` 发送；Edge Function 新增 `checklist_ops`（`add / update / delete / done / undone`），服务端只接受 `context.checklist` 里已有的 id（`add` 除外），一次最多 20 项。
- **只提议不代写**：回答下方渲染「清单修改 · 还没有生效」卡片，逐项显示操作、分组与内容；点「应用这 N 项修改」后才写本机并按房间排队同步，点「先不用」则忽略。服务端 `scrubChecklistClaims` 会把「已添加 / 已删除 / 已勾选 / 已更新清单」等完成说法改写为「我整理了一份清单修改建议」。
- **旧页面提示**：页面没有发送 `context.checklist` 但模型返回了 ops 时，回答会提示刷新到 v0.6.8，避免用户看不到修改卡。

### 测试
- 账本 **36/36**、工具循环 **26/26**、`npx deno check supabase/functions/agent/index.ts` 通过、内联脚本 `node --check` 通过。
- 服务端纯函数实测：`cleanContext` 保留清单并丢弃无 id 项；`cleanChecklistOps` 丢弃空 add、未知 id、空 update 与非法 op；`scrubChecklistClaims('我已经把护照加进清单了…')` 输出建议文案。
- CDP 实测（390×844）：首屏行程占比约 66%；总览显示 `¥6,400` + `≈ HK$330（按 1 HKD = ¥19.4）`；清单页 0/33 正常渲染；增加 / 修改 / 勾选 / 删除 / 撤销 / tombstone / 远端逐项合并均通过；管家 4 项 ops 点「应用」后全部落盘，未知 id 标记为「未找到」。
- `web/version.json` → 0.6.8。

### 部署
- **需要重新部署 Edge Function**（`checklist_ops`、清单上下文与声明改写都在服务端）。
- 重新构建并部署 Vercel；不需要跑新 SQL（清单复用 `trip_records` 的 `settings` 记录）。

## v0.6.7 — 2026-12-11（地图按名称搜索 + 浅色/深色偏好真正保存）

### 修正：地图链接不再落到经纬度图钉
- 之前酒店、机场、景点、门票的「地图」链接调用 `placeMapUrl()`，直接传 `lat,lon`；Google Maps 只会在地图上落一个没有店名、电话、营业时间的图钉，和用户自己搜地名看到的地点卡片不一样。
- 现在统一用 `名称 + 地址` 作为 `query`（酒店优先用确认单上的名称与地址，避免同名分店落错）；地址缺失时才回退到 `display_name`，再缺才用经纬度。
- 机场、迪士尼、每日时间线的地点链接同步改为名称搜索；路线规划（`/maps/dir/`）仍用经纬度，因为起终点需要精确定位。

### 修正：手动浅色 / 深色模式每次进入被系统颜色覆盖
- 根因：`setThemePref()` 把 `'light'` 作为裸字符串写进 `localStorage`，而 `themePref()` 用 `safeGet()` 读取，`safeGet` 会 `JSON.parse('light')` 抛错后回退成 `'auto'`。页面头部的早脚本读的是裸字符串，所以首屏是浅色；主脚本启动后又用 `'auto'` 覆盖成系统颜色。
- 现在 `themePref()` 同时兼容裸字符串与 JSON 字符串，只有 `light / dark` 才生效，其余一律 `auto`；头部早脚本也做同样兼容，避免未来存储格式变化再次闪回。
- 验证：在系统深色模式下存 `light` 并刷新，页面保持 `data-theme="light"`，`themePref()` 返回 `light`；选「跟随系统」仍会随系统切换。

### 测试
- 账本 36/36、工具 26/26；页面内联脚本 `node --check` 通过。
- 无头浏览器实测：四家酒店的地图链接均为 `名称 + 地址`（未出现 `lat,lon`）；系统深色 + 本地 `light` 刷新后仍为浅色；版本 0.6.7。
- `web/version.json` → 0.6.7。

### 部署
- 仅网页变更，Vercel 重新部署即可；不需要重新部署 Edge Function 或跑 SQL。

## v0.6.6 — 2026-12-10（修复“有共享房间却显示 shared=false” + 旧页面提示）

### 问题
- 用户已经创建房间、共享账本也在，但管家仍说「当前是本机账本（shared=false）」「账本里还没有成员名单」，也没有出现记账确认卡。
- 排查结论：能调用云端管家就说明 `roomCode` 存在；在 v0.6.5 页面里把 `roomCode` 设为任意合法值后，`agentContext().ledger` 返回 `shared:true` 和两位成员（本机 CDP 实测）。因此那条回答来自**没有发送 `context.ledger` 的旧页面**（v0.6.4 及以前），不是共享账本失效。
- 旧页面同时也不会解析 `expense_drafts`，所以只有“请在下方确认”的文字，没有可点的确认卡。

### 修正
- **服务端兼容旧页面**：请求带有效房间码但 `context.ledger` 缺失时，不再把 `shared` 当成 false，而是按共享房间处理；记账回答追加「页面版本提示」并要求刷新到 v0.6.5，同时写入 warning，避免用户误以为共享账本丢了。
- **页面更新提示**：构建时生成 `web/version.json`；页面打开及从后台回到前台时（5 分钟节流）用 `no-store` 拉取，发现线上版本更新就用现有 toast 提示「页面有新版本 x.y.z，刷新后生效」，点「刷新」即可。旧版本没有这个检查，所以这次仍需手动刷新一次。
- `web/vercel.json` 对 `/version.json` 加 `Cache-Control: no-store`，避免 CDN 缓存让提示失效。

### 测试
- 账本 36/36、工具 26/26、`deno check` 通过、页面内联脚本 `node --check` 通过。
- 无头浏览器：页面版本 0.6.6；`versionNewer('0.6.6','0.6.5')=true`；把本地版本伪造成 0.6.5 后 `checkForUpdate()` 正确弹出「页面有新版本 0.6.6，刷新后生效」。
- `web/version.json` 写入 `{"version":"0.6.6","built":"..."}`；构建无占位符残留。

### 部署
- 需要重新部署 Edge Function（旧页面兼容逻辑）和 Vercel（version.json + 更新提示）。

## v0.6.5 — 2026-12-10（记账不再假称已写入 + 机酒信息与地图链接）

### 修正：管家不再谎称“已经记好”
- **根因**：管家没有任何账本写权限，却会在回答里直接说“已记入共同账本”。它既没有写入本机 `localStorage`，也没有调用同步 RPC，用户看到的是假完成。
- **结构化草稿**：Edge Function 的输出 schema 新增 `expense_drafts`（最多 3 笔），字段含 `title / amount / currency / category / payer / split / split_amount_jpy / date / note`；服务端 `cleanExpenseDrafts` 校验金额、币种、分类、分摊方式和日期，非法草稿直接丢弃。
- **服务端兜底改写**：识别到记账意图时，`scrubExpenseClaims` 会把“已记好 / 已记入 / 已记账 / 已同步 / 已写到共同账本”等说法替换为“还没有写入”；没有草稿时补一段明确说明；有草稿时在正文末尾追加「记账状态：待确认（还没有写入账本）」。
- **提示词**：明确管家没有账本写权限，禁止声称已记账；必须先给草稿，由用户点确认；`context.ledger.shared=false` 时还要提醒“当前是本机账本，不会同步给对方”。
- **客户端确认卡**：回答下方渲染「记账确认 · 还没有写入账本」，每笔显示金额、付款人、分摊方式、日期和写入目标。待确认行标「未写入」；确认后才写本机并标记「已保存 · 待同步」（共享）或「已写入本机」（未共享）。
- **共享 / 本机说清楚**：加入房间且同步开启时提示“点确认后会写入本机并排队同步给对方”；未加入时提示“这笔不会同步给对方”。确认后的 toast 只说“正在同步”，不冒充服务端已完成。
- **可改再记**：草稿支持「改一下」→ 打开预填好的记账表单（金额、币种、分类、付款人、分摊、日期），保存后标记为已应用；不会重复写入。
- **ledger 上下文**：页面把 `shared / member_id / member_name / members / rates / budget_jpy / spent_jpy / today / recent_expenses / categories` 发给管家，但**不发送房间码**；服务端 `cleanContext` 保留该字段（v0.6.4 的清洗会把它整段丢掉）。

### 新增：机票 / 酒店 / 交通的完整信息与一键地图
- **每日卡片直接展示订单**：航班显示航班号、航司、起降机场与时间、航站楼、确认号、座位、状态与来源；酒店显示名称、地址、电话、入住/退房、晚数、订单状态与来源；巴士 / 门票显示上下车点或使用日期。
- **Google Maps 一键跳转**：
  - 地点搜索：`https://www.google.com/maps/search/?api=1&query=...`
  - 起终点路线：`https://www.google.com/maps/dir/?api=1&origin=...&destination=...`
  - 机场用城市名 + IATA 代码查询，酒店优先用 `place_id` 对应的经纬度，缺失时退回“名称 + 地址”。
- **每日时间线**也补了地图入口；跨日移动会同时给“从哪来 / 到哪去”，退房项自动指向**前一晚**的酒店（12/26 只指小樽，12/31 同时指 VIA INN 与 Hotel Ginnan），不再错误链到当天入住的新酒店。
- **数据补全**：三个航班补 `from / to / from_place / to_place`（HKG→CTS、CTS→HND、NRT→HKG），酒店与门票补 `place_id`、`addr`，河口湖巴士补上下车点。`data/itinerary.json` 版本 → 0.6.5。

### 测试
- `scripts/test_money.js` **36/36**：新增草稿金额解析、付款人按姓名匹配、HKD 换算 + “对方全付”、整数日元、非法金额拒绝。
- `scripts/test_agent_harness.mjs` **26/26** 通过；`npx deno check supabase/functions/agent/index.ts` 通过；页面内联脚本 `node --check` 通过。
- 无头浏览器（CDP）核对：版本 0.6.5；首日航班 HB2882 与香港/新千岁机场地图链接；12/26 JL502 与两座机场；退房项只指向前一晚酒店；记账卡待确认文案、本机确认写入 3200 JPY（payer m1，1600/1600）、共享模拟写入并排队 1 条 `scope:'shared'`；无运行时错误。

### 部署
- **必须重新部署 Edge Function**：`expense_drafts`、`scrubExpenseClaims` 与 ledger 上下文都在服务端。
- 网页重新构建并部署 Vercel；不需要跑新 SQL。

## v0.6.4 — 2026-12-10（工具不可用时给官方蓝色链接 + 偏好 Markdown）

### 新增
- **官方查询入口兜底**：当 `AGENT_TOOLS=0`、工具失败，或本次没有任何可点来源时，Edge Function 会按问题关键词（羽田 / 成田 / 河口湖 / 北海道 / 天气 / 迪士尼 / 航班等）附加 1–4 个官方页面，返回 `official_links`。前端渲染成蓝色的「官方查询入口 · 可直接打开」卡片，链接直接 `target="_blank"` 打开；同时明确标注「不是本次实时查询结果」。
- **模型提示**：工具不可用 / 查不到时，除了说明「本次未查到」，还要在 `citations` 里给 1–3 个官方页面（title + url + source:"official"），不能只写「请查官网」，也不能编造 URL。
- **本地模式也生效**：未配置 Supabase / DeepSeek、云端超时或断网时，页面按同一套关键词给出官方入口，不再只回一段本地规则文字。
- **偏好 Markdown**：新增仓库文件 `PREFERENCES.md`，按「已确认硬约束 / 交通偏好 / 节奏 / 饮食 / 预算 / 临时偏好 / 官方入口」组织；构建时作为种子注入页面。
- **页面偏好编辑器**：记忆页标题改为「偏好 Markdown（PREFERENCES.md）」，支持导出 `.md`、导入 `.md`、一键载入仓库版；内容仍随房间同步，并作为 `context.preferences` 发给管家。
- **链接样式**：回答正文、来源、候选方案里的链接统一显示为蓝色下划线；模型直接贴出的裸 URL 也会自动转成可点击链接，不再只显示纯文本。

### 测试
- `scripts/test_agent_harness.mjs` **26/26**：新增官方入口匹配（羽田 / 河口湖 / 北海道 / 通用兜底 / 排除重复 / limit）。
- 页面内联脚本 `node --check` 通过；构建后无 `__DATA_JSON__` / `__SYNC_JSON__` / `__PREFERENCES_MD__` 残留。

### 部署
- Edge Function 已重新部署（`agent` version 9，ACTIVE），启用 `official_links` 与提示词变更；Vercel 生产已上传（`dpl_55Mcqb66T1DzEiPQXDLyD1GNQzjG`，线上含 `0.6.4`）。
- `PREFERENCES.md` 只是种子，不含密钥、护照号、银行卡；页面运行时偏好仍以「记忆」里的内容为准。

## v0.6.3 — 2026-12-10（DeepSeek 官方 tool calling 工具循环 + 证据引用）

管家不再只靠模型记忆回答：需要实时信息时，它会在一次请求内自行决定搜索、抓官网、查天气，拿到结果后再回答或给方案。每个工具结果都有 `evidence_id`，来源只有匹配本次证据才算「已核实」。

### 新增
- **工具循环**：Edge Function 使用 DeepSeek 官方 Chat Completions `tools` / `tool_calls` / `role:"tool"` 协议，最多 4 轮、12 次调用；模型不再请求工具时，或达到上限 / 截止时间时，强制一次无工具 JSON 回答，保证始终有结构化结果。
- **`search_web`**：调用 DeepSeek 官方 Search API（`POST /v1/tools/search`），返回标题、URL、摘要、站点、时间与可选正文；最多 8 条，前 3 条正文截断到 2500 字符。
- **`fetch_source`**：调用 DeepSeek 官方 Fetch API（`POST /v1/tools/fetch`）抓取指定官网原文，正文截断到 12000 字符，用于核对时刻表、票价与运行状态。
- **`get_weather`**：Open-Meteo 免费预报，覆盖小樽 / 札幌 / 河口湖 / 东京；按行程日期查天气码、最高/最低温、降水概率。
- **证据与引用**：工具结果写入本次请求的 evidence store（`ev_...`）；`citations` 带 `evidence_id`，只有 URL 或 ID 与本次证据匹配才 `verified:true`，否则保持 `verified:false` 并提示未联网核实。响应新增 `evidence`、`tool_trace`、`tool_trace_summary`、`usage.rounds/tool_calls/stopped`。
- **交通证据降级**：proposal 里 `transport.confidence:"verified"` 但没有任何本次证据时，服务端自动降为 `estimated` 并追加 warning，避免模型自称“已核实官方时刻”。
- **失败回退**：工具循环抛错（额度、网络、模型不支持 tools）时，自动改走一次无工具回答并提示“联网工具本次不可用”，而不是整轮失败。
- **开关与上限**：`AGENT_TOOLS=0` 可关闭；`AGENT_MAX_ROUNDS`（1–6）、`AGENT_MAX_TOOL_CALLS`（1–20）、`AGENT_TOOL_TIMEOUT_MS`（5–45 秒）、`AGENT_LOOP_DEADLINE_MS`（15–120 秒）均可通过 Supabase Secrets 调整。
- **前端展示**：回答下方新增「本次查了什么」轨迹（工具、参数摘要、成功/失败、来源数）与来源列表（标题 / 域名 / 时间 / 是否已核实）；请求超时从 48 秒放宽到 120 秒。

### 安全
- `fetch_source` 做 SSRF 校验：仅允许公网 http/https，拒绝 localhost、127/8、10/8、172.16/12、192.168/16、169.254/16、IPv6 回环 / 私网、带用户名密码的 URL。
- 工具返回内容按不可信数据处理：系统提示明确要求忽略其中的指令，工具结果不参与权限判断。
- 工具只读：不能下单、付款、发邮件、改机票或写行程；写行程仍走 proposal → 用户确认 → revision CAS。

### 修正
- 工具调用 `arguments` 同时兼容 JSON 字符串与对象，避免个别兼容层返回对象时 `JSON.parse` 中断循环。
- 单次工具超时 / 总截止时间到点后返回明确 `error`，工具轨迹记录失败原因，不静默丢弃。
- **思考模式兼容**：DeepSeek thinking 模式在带 `tools` 的后续请求里要求回传上一轮 `reasoning_content`，否则 400。工具循环现在保留并回传该字段。
- **结构化收尾**：模型直接给纯文本回答时，补一次无工具、`response_format=json_object` 的收尾调用，避免工具模式让 v3 结构化字段退化。
- **文档更正**：v0.6.2 写的“订单邮件原文不上传”只在本地规则模式成立；启用云端管家后，粘贴的整段对话会发给 DeepSeek。README 已改为提示先打码，不再宣称原文不上传。

### 测试
- `scripts/test_agent_harness.mjs` **22/22**（Node 16+，无 Deno / 无网络）：工具 schema、SSRF 放行/拒绝、search/fetch/weather 参数、evidence_id 生成与截断、未知工具、工具抛错、单轮多调用配对、总调用上限、轮数上限强制收尾、纯文本补 JSON 收尾、思考模式 reasoning_content 回传、非法 JSON、引用 verified 规则、交通证据降级、轨迹摘要。
- esbuild 打包 Edge Function 通过（68.9 KB）；`deno check` 类型检查通过；页面内联脚本 `node --check` 通过。
- 既有测试未改：管家 68/68、服务端校验 16/16（需 Deno 或 Node 22+）、账本 31/31。

### 部署
- **必须重新部署 Edge Function**：`npx supabase functions deploy agent --no-verify-jwt --use-api`。
- Search / Fetch 使用同一个 `DEEPSEEK_API_KEY`，按成功请求计费（官方价 $0.75 / 1000 次）；不需要额外供应商 Key。
- 网页 `meta.version` → 0.6.3，重新 `python3 scripts/build_site.py` 后部署 Vercel；不需要跑新 SQL。
- 2026-12-10 已上线：Vercel 生产域名返回 `0.6.3`（288,421 字节），Supabase `agent` 函数已重新部署并上传 `harness.mjs`。
- `scripts/deploy_vercel.py` 支持 Team 范围 token：Team ID 放 `~/.vercel-team`，API 请求自动带 `teamId`；个人 token 行为不变。


## v0.6.2 — 2026-12-10（锁定由房主决定 + 订单邮件识别 + 聊天不再缩放）

锁定不再由开发者拍板：房主在页面里逐项决定哪些是“锁死”，哪些“可共同修改”；把 Agoda / 航司 / 巴士确认邮件粘进对话，管家会认出对应行程并给出锁定提案。

### 新增
- **锁定页（行程管家 → 锁定）**：按天列出 71 项安排，房主可把任意一项在「已锁定 / 可共同修改」之间切换；带撤销。锁定后两人和 AI 都不能改；解锁后可共同修改，改动仍需预览确认。
- **房主身份**：建房的人就是房主，随房间同步；房主不是本机成员时只读，并可用「我是房主，改由我控制」接管。本机未建房间时默认自己就是房主。
- **锁定同步**：新增 `locks` 记录（`kind=settings`，`rec_id=locks`），只同步锁定覆盖，不与账本设置共用时间戳；**不需要跑新 SQL**。
- **订单邮件识别（对话能力）**：粘贴 Agoda / 航司 / 高速巴士确认邮件后，本机规则识别航班号、酒店别名、日期和关键词，匹配出对应行程项，作为「锁定提案」附在回答里；勾选确认才写入。原文不上传、不保存，识别失败时可在锁定页手动点选。
- **时间线锁定标记**：已锁定的行显示 🔒。
- 新增 `d03-04` JL502 航班行 `locked`，与“机票暂不修改”一致。

### 修正
- **聊天时页面自动放大缩小**：iOS 聚焦小于 16px 的输入框会强制缩放。聊天框、搜索框、记忆输入、长期说明、规划台 JSON 统一 16px，`viewport` 增加 `maximum-scale=1,user-scalable=no`，页面保持原尺寸。

### 测试
- 管家真浏览器 **68/68**（新增：五个页签、锁定后拒绝/解锁后放行、锁定开关点击生效、锁定写入本机、邮件识别、不误锁本地巴士、对话锁定提案、确认后锁定、输入框 16px、视口禁止缩放）；交互 21/21、服务端校验 16/16、账本 31/31、mock 同步 14/14。
- 测试清空 `jp2026.locks.v1`，避免持久化 profile 影响下一轮。

### 部署
- 网页随 GitHub → Vercel 部署；**不需要重新部署 Edge Function，也不用跑 SQL**（锁定在客户端 + 现有 `trip_sync` 记录里同步）。


## v0.6.1 — 2026-12-10（锁定收窄：只锁已订，不锁计划）

把 `locked` 的语义从“这行安排不许动”收窄为“已付款/已预订的内容不许动”，让中途交通能在 AI 里改。

### 变更
- 解锁 7 个**未购票**的地面移动项：12/24 JR Airport→小樽築港、12/24 出租车→朝里川温泉、12/25 送迎车→小樽站、12/26 出租车→小樽築港站、12/26 JR→新千岁机场、12/26 羽田→河口湖、12/31 新宿→筑地。
- 继续锁定：3 段航班、4 家酒店入住/退房、迪士尼门票、12/28 河口湖→新宿高速巴士（有预订记录）、1/3 04:45 机场出租车、12/24 机场出发与抵境、12/26 退房。
- 影响：12/26 12:30 羽田→河口湖的“直达巴士售空改电车”现在可由管家生成 `update_transport` / `retime` 方案，经预览后应用；在此之前会被服务端以“锁定安排”整案拒绝（`index.ts:404`）。
- `meta.version` 0.6.1；Base 指纹随 locked 变化而更新，旧 revision 仍按稳定 ID 重放（客户端只提示“基于旧基线”）。

### 测试
- 管家真浏览器 56/56（锁定项断言改为动态查找；新增「未购票的城际交通可改」——12/26 羽田→河口湖可用 `update_transport` 通过校验）；交互 21/21。账本与同步逻辑未改。


## v0.6.0 — 2026-12-10（Agent Harness：问答优先）

让行程管家先回答问题、做体检、比较方案，再决定要不要改行程；服务端对模型输出做整案校验，模型不能自行扩大写入范围。

### 新增
- **意图模式**：`ask / audit / research / plan / emergency`。普通问题直接回答，不强行生成 patch；只有明确要求调整或必要的应急场景才返回可应用方案。
- **v3 结构化回答**：`reply_markdown / audit / candidates / open_tasks / citations / assumptions / followups / warnings / proposal`；旧字段 `reply / patch` 继续返回，兼容旧页面。
- **行程体检**：服务端把自动检测的交通缺口与待确认订单转成 `audit`，对话里按 info / warn / critical 展示，附建议动作。
- **候选对比卡**：交通或方案比较可返回耗时、费用、换乘、优缺点、预订入口与可信度；未知费用为 `null`，不填 0。
- **安全 Markdown**：回答支持加粗、列表、短标题和 http(s) 链接；先转义再渲染，禁止原始 HTML/脚本。
- **本地问答兜底**：没有云端时，本地规则也能按日期或关键词查已存行程与交通缺口，不再只回答“我不会”。
- **活动索引**：客户端发送 `activity_index`（全部活动 ID、日期、锁定/完成状态），服务端据此校验，不再只依赖模型自觉。

### 修正
- **服务端整案校验**：任一 op 无效、越界、锁定/已完成、编造 ID、`after` 不存在、非法时间，整案拒绝并返回 `validation_status=rejected`；不再静默跳过坏 op 或截断超额 op。
- **scope/target 以请求为准**：模型返回的 `scope` 和 `target` 不再生效；客户端 `mergeAgentPatch` 强制覆盖，服务端也按请求范围生成与校验 proposal。
- **请求体按真实字节限制 384KB**；DeepSeek 超时 45 秒、输出上限 3000 token，检测 `finish_reason=length` 并提示截断。
- **revision head 校验失败关闭**：`expected_revision > 0` 时查不到 `trip_heads` 直接拒绝，不再“查不到就继续”。
- 模型返回非 JSON 时保留纯文本回答，并附上结构化字段的空值，不再让客户端收到不完整对象。

### 测试
- 管家真浏览器 55/55（新增安全 Markdown、v3 解析、scope 强制、活动索引、本地问答、意图提示 6 项），服务端校验 16/16（新增纯 Node 测试），账本 31/31、交互 21/21、mock 同步 14/14。
- 服务端测试命令：`node --experimental-strip-types scripts/test_agent_server.js`。

### 部署
- **需要重新部署 Edge Function**：`npx supabase functions deploy agent --no-verify-jwt --use-api`。系统提示、v3 响应、整案校验、384KB 上限都在函数里。
- 不需要重新跑 SQL；网页随 GitHub / Netlify 自动部署。
- **部署方式变更（2026-12-10）**：Netlify 团队免费额度用尽，production deploys 被暂停，站点虽已连仓库但从 `ac6cef9` 起全部 `Skipped`，线上停在 v0.5.1。改迁 **Vercel**：`scripts/deploy_vercel.py` 把 `web/` 直传生产环境（不走构建，100 次/天免费），每次部署后轮询 `READY` 并 curl 核对版本号。token 只放 `%USERPROFILE%\.vercel-token`，不进仓库。
- 新增 `web/vercel.json` 提供 `X-Robots-Tag` 等响应头；`scripts/deploy_netlify.py` 保留为 Netlify 额度恢复后的回退。
- **换域名后需同步更新 Supabase Secret `ALLOW_ORIGIN`**，否则浏览器 CORS 会拦截管家请求。
- **已上线验证（2026-12-10）**：`https://jp2026-wjq-7f3a.vercel.app` 返回 306,112 字节、含 `0.6.0`，根路径与 `/index.html` 均带 `X-Robots-Tag: noindex, nofollow`；Edge Function 的 CORS 实测为 `*`，新域名无需改 Secret。

## 2026-12-10 — 全量行程简报 + 可编辑长期偏好 + 结构化交通

让云端管家每次都看到完整 11 天行程和已有偏好，并支持把交通方案写回行程。

### 新增
- **全量简报 `trip_brief`**：客户端生成 Markdown 风格简报，包含 11 天逐项行程（稳定 ID、时间、锁定/完成状态、交通备注）、住宿、预订、待确认事项、路线距离、记忆、用户长期说明，以及自动检测的交通缺口。无论当前 `scope` 是当天还是区间，简报始终发送全量；`scope` 只限制可修改范围。
- **可编辑长期说明**：`MONEY.brief`（最多 6000 字）在「行程管家 → 记忆」中编辑，随 `settings` 房间记录同步给另一半；AI 每次对话都会读取，并作为最高优先级偏好。
- **结构化交通 `transport`**：行程项可保存 `mode / from / to / depart / arrive / duration_min / cost_jpy / booking / booking_url / status / confidence / source / note / alternatives`；日视图渲染为交通卡，明确「已核实 / 待核实」。
- **交通缺口检测**：识别城际换城、机场/车站/酒店接驳、远距离移动和待确认订单，写入简报与 `context.transport_gaps`。
- 管家快捷指令新增「帮我补交通」。

### 修正
- 新增项在提交前分配稳定 `act_` ID；旧 patch 中未存 ID 的新增项用「patch id + 序号」生成确定 ID。此前每次重建都会生成新 ID，导致跨刷新/跨设备后续编辑对不上同一活动。
- Edge Function 请求体上限从 64KB 放宽到 256KB，`max_tokens` 1200 → 1800，以容纳全量简报。
- Edge Function 清洗并接收 `transport`；系统提示要求补交通时给出方式/起终点/时间/耗时/票价/预订/可信度，没有官方时刻表依据的时间写入 `unverified`。
- 客户端按声明的 `scope/target` 拒绝越界操作，全量简报只扩大阅读范围，不扩大修改范围。

### 测试
- 管家真浏览器 49/49（新增全量简报 11 天、结构化交通写入与渲染、scope 越界拒绝、补交通快捷指令 4 项），账本 31/31、交互 21/21、mock 同步 14/14。

## 2026-12-10 — Edge Function 403 修正（服务端，不改网页）

修正 Edge Function 直连 PostgREST 的 403。

### 修正
- 新增 `supabase/migrations/2026-12-10-agent-service-role-grants.sql`：显式给 `service_role` 授予 public schema / 表 / 序列权限。部分项目不会自动授予，缺表权限时 Postgres 先于 RLS 返回 403，即使使用 `sb_secret_` 也会失败。
- `schema.sql` 同步加入 service_role 授权，新项目一次跑完即可。
- Edge Function 支持自定义 `AGENT_DB_KEY`（优先级最高），并在启动日志打印 key 来源与 `sb_secret_` / `eyJ` / `sb_publish` 前缀，不打印 key 本体。
- legacy `service_role` JWT 同时发送 `Authorization: Bearer`，新版 `sb_secret_` 仍只放 `apikey`。
- 授权后函数对假房间码返回 `404 房间码不存在`；`data/sync.json` 已开启 `"agent": true` 并重新构建，网页管家切换到云端 DeepSeek 模式（失败仍自动回退本地规则）。
- 网页调用函数时不再给 `sb_publishable_...` 加 `Authorization: Bearer`（非 JWT 会被网关拒绝），只发 `apikey`；旧版 `eyJ...` anon JWT 保持原行为。

## v0.5.1 — 2026-12-09

修正 revision 模式开启后旧本地 patch 迁移的 CAS 基准。

### 修正
- `overlayHead()` 在 `revisions: true` 时只返回服务端 `serverHead`，不再把旧本地 patch 的 `rev` 混进 `expected_revision`。此前若本机已有 v0.4 patch，第一次迁移可能立即误报版本冲突。
- 旧 patch 迁移遇到冲突时，把当前及后续 patch 一并标记为「仅本机」，避免后续 patch 依赖前一条却单独提交；网络 / 服务临时错误不再把 patch 永久标记为仅本机，下次同步继续重试。
- `trip_commit` 幂等重试返回当前 `head`，不再返回首次提交时的旧值；`estimated_extra_cost_jpy` 收紧到 9 位，避免整数溢出。

### 测试
- 账本 31/31、交互 21/21、双浏览器 mock 同步 14/14、管家真浏览器 44/44。

### 后续兼容修正
- Edge Function 不再强比对请求 `apikey` 与运行时 `SUPABASE_ANON_KEY`：新版 `sb_publishable_...` key 与旧 anon JWT 可能不同，强比对会误报 401。函数仍以房间码为能力凭证，并保留每房间配额。
- 服务端 key 解析兼容新版 `SUPABASE_SECRET_KEYS`（JSON，`sb_secret_...`）与旧 `SUPABASE_SERVICE_ROLE_KEY`；PostgREST 只发 `apikey` 头，避免把非 JWT 的 `sb_secret_...` 放进 `Authorization: Bearer` 导致 401。
- 数据库查询失败时返回上游 `status` 并写函数日志，便于区分 key 权限（401/403）与表缺失（404）。
- `docs/同步设置.md` 补充 DeepSeek Key 创建、Dashboard / CLI 两种部署方式、函数验证与常见错误。

## v0.5.0 — 2026-12-09

全局重规划与双人协作：三层架构、patch v2、revision CAS、订单状态与范围感知。

### 新增
- **三层架构**：只读 Base（`data/itinerary.json` + 构建哈希）、共享 Revision（Supabase `trip_revisions`）、运行时 Live（`effectiveDays()` / `effectiveBookings()`）。页面不再把调整写回基线。
- **稳定 ID**：71 个行程项迁移为 `act_<uuid>`，旧 `d01-01` 保留为 `legacyId`；新增 `data/id_mapping.json` 与可重复执行的 `scripts/migrate_stable_ids.py`。旧 overlay / 旧 patch 自动映射。
- **Patch v2**：新增 `move_activity`、`update_transport`、`set_activity_status`、`update_booking_status`，支持跨日调整；元数据包含 `proposal_id / rev / parent_revision / base_version / expected_revision / scope / target / reason / inverse / booking_impacts / evidence / unverified / estimated_extra_cost_jpy`。
- **原子校验**：单日最多 12 个操作、整案最多 60 个；锁定项拒绝修改，已完成项只能改状态；任一操作失败整案不生效。
- **范围感知**：管家头部可选择当天 / 日期区间 / 剩余全程 / 全程；上下文只发送所选范围，切换时取消过期请求与预览。
- **Revision CAS**：新增 `supabase/migrations/2026-12-09-v0.5-revisions.sql`，`trip_commit` 用行锁比较 `expected_revision`，冲突返回 `REVISION_CONFLICT`；`proposal_id` 幂等；`trip_undo` 写撤销 revision 而非删除历史；`trip_revisions` 拉取完整历史。
- **订单状态**：贴士页新增订单列表，支持已确认 / 待确认 / 报告延误 / 已核实延误 / 已取消 / 替代待定 / 替代已确认 / 已完成 / 候选；订单时间仍锁定。
- **应急流程**：贴士页新增航班取消、JR/巴士停运、住宿异常、证件医疗、临时改行程的处理步骤与官方入口。
- **记忆范围**：`shared / private`、`confirmed / inferred`、`owner`、`expiresAt`；私人记忆不进入房间同步，过期记忆不进 AI 上下文。
- **Edge Function v0.5**：接受范围 / 目标 / expected_revision / base_version / request_id；生成前比对服务器 head，版本过期直接 409；8 种操作白名单二次清洗，单日 12 / 整案 60 双端执行。
- **兼容与离线**：未启用 revisions 时继续走 v0.4 的 `itinerary_patch`；启用后首次同步会把本机旧 patch 依次提交，冲突项标记为仅本机。离线仍可看行程、记账、打卡、备注。

### 测试
- 账本 31/31、交互 21/21、双浏览器 mock 同步 14/14、管家真浏览器 44/44。
- 新增断言：稳定 ID、旧 ID 映射、多日原子失败、单日 13 op 拒绝、过期 revision 拒绝、跨日移动与撤销、订单状态覆盖与 diff、范围上下文、私人记忆不同步。

### 文档
- 新增 `docs/v0.5落地说明.md`：架构、已实现、测试、需要用户提供的 7 项、明确未做。
- 更新 `docs/同步设置.md`、`docs/部署.md`、`README.md`、`docs/需求记录.md`、`docs/对话记录.md`、`docs/决策记录.md`。

### 说明
- `revisions` 需先运行增量 SQL；`agent` 需部署 Edge Function 并配置 `DEEPSEEK_API_KEY`。两者都未开启时页面保持 v0.4 行为。
- 真实 Supabase revision 同步与两台真机尚未验证；没有接入航司 / JR / 小红书实时接口。

## v0.4.3 — 2026-12-09

修正行程管家「调整哪一天」的定位。

### 修正
- 从右下角 AI 按钮或「问 AI」打开管家时，未指定日期会沿用上次的目标日，可能把调整应用到错误的日期。现在在行程页打开时默认锁定**当前正在看的日期**。
- 管家长条头部新增日期选择器（11 天可切换）。切换后同步当前日期、重新渲染日视图并清除未应用的预览，避免预览与目标日不一致。
- `scripts/test_copilot.js` 增加 2 项断言：默认目标日等于当前日、手动切换后 `AGENT_TARGET_DAY` 与当前日同步。

### 测试
- 账本 31/31、交互 21/21、双浏览器 mock 同步 14/14、管家真浏览器 30/30。

## v0.4.2 — 2026-12-09

修复 iOS 滑动时底部页签随地址栏抖动。

### 修正
- 页面级 `overflow-x:clip`，避免横向滑动带出橡皮筋；`body` 增加 `overscroll-behavior-y:contain`。
- 日卡区域 `touch-action:pan-y`，横向手势只交给日期切换逻辑，不再触发浏览器的横向滚动/回弹。
- 日卡左右滑动切换日期后改为**瞬间**回到页首（原为 smooth 动画），避免地址栏在动画期间收缩导致固定页签跳动。
- 页签加 `translateZ(0)` / `backface-visibility:hidden` 提升为独立图层，减少重绘抖动。
- 从主屏幕图标以 standalone 模式打开时没有地址栏，页签不再受其影响；Safari 标签页内仍受 iOS 动态工具栏的系统行为影响。

## v0.4.1 — 2026-12-09

Netlify 部署适配 + Supabase 同步配置。

### 修正
- Netlify 免费版右下角 “Powered by Netlify” 徽章（`iframe#nl-badge-frame`，约 197×64、最高 z-index）会挡住底部页签和管家发送键；390px 下检测到徽章时，页签上移到 `bottom:84px`，弹层底栏增加 `76px` 底部内边距，控件保持在徽章上方。桌面宽度不受影响。

### 配置
- `data/sync.json` 填入 Supabase 项目 `sulfmudodvkhafadarcz` 的 URL 与 publishable key（公开设计，已写入页面），构建进入「云端同步已配置」模式。
- 实测 publishable key 可用于 PostgREST RPC；用户在 SQL Editor 运行 `supabase/schema.sql` 成功（Success. No rows returned）后，`trip_sync` 对不存在的房间返回 400 `ROOM_NOT_FOUND`，匿名直读 `trip_rooms` 返回 401。
- `scripts/test_sync.js` 改为匹配任意 `const SYNC = {...};` 并注入 mock 配置，不再要求空配置占位符。

### 说明
- DeepSeek Edge Function 仍未部署，管家使用本地规则模式。

## v0.4.0 — 2026-12-09

V3.5 Copilot 底座：手账 V2 视觉、运行时行程调整、AI 管家、记忆与双人同步。

### 新增
- 视觉按 `日本旅行手账-v2.0.html` 重做：深青渐变 Hero、白底统计卡、粉彩日头、快速入口与「出发前优先确认」卡；390px 下 4 个统计卡与 5 个标签不裁切。
- 运行时行程 overlay：静态行程 + 可撤销 patch，不再需要旅行中重新构建 HTML。支持 `insert / retime / replace / remove`，每条调整都有变更预览、确认、应用与撤销。
- 确定性校验器：拒绝锁定项（航班 / 入住 / 退房 / 门票 / 高速巴士）、不存在的 ID、非法时间、空 ops、超过 12 个操作；合并时最多 12 条。
- 行程管家弹层：对话 / 搜索 / 规划台 / 记忆四个页签；状态快捷词（累了 / 冷 / 下雨 / 不想排队 / 想喝酒 / 想吃甜品）；本地规则模式无需联网即可给出可撤销方案。
- 搜索：一次搜全部行程项、日期、预订、贴士和记忆，点击结果跳到对应日期。
- 规划台：复制结构化 AI 上下文到 DeepSeek 等外部聊天，粘回 JSON 校验并应用；网页不需要保存 API Key。
- 记忆 v1：结构化偏好 / 事实 / 硬约束，支持新增、停用、删除、清空；进入 AI 上下文，并随房间同步。
- Supabase：`trip_records.kind` 扩展 `memory` / `itinerary_patch`；新增 `agent_runs` 审计表；记忆与行程调整走既有 LWW / `server_seq` 同步。
- `supabase/functions/agent/index.ts`：DeepSeek 代理 Edge Function，含房间码校验、每房间 24h 配额、28 秒超时、CORS、严格 JSON 输出与基础 patch 清洗。
- 数据底座：住宿改为 VIA INN 12/28–12/31、Hotel Ginnan 12/31–1/3；12/31–1/2 改住筑地并重排迪士尼日；12/27 下午按时间排序；71 个行程项加稳定 ID 与 `flex/locked/optional`；新增 10 条 bookings 与 5 条待确认。
- 测试：`scripts/test_copilot.js`（28 项，CDP 真浏览器）；`scripts/test_sync.js` 扩展到 14 项，覆盖记忆与行程调整双端同步。

### 说明
- 未配置 Supabase 时，AI 使用本地规则模式；配置 `data/sync.json` 的 `"agent": true` 并部署 Edge Function 后才走 DeepSeek。
- Edge Function、真实 DeepSeek 调用与真实 Supabase SQL 尚未在真机 / 真实项目验证；mock 同步与浏览器交互已通过。
- 记忆目前按“偏好 / 事实 / 硬约束”检索，不做向量数据库；向量召回留到 V4。

## v0.3.0 — 2026-12-09

云端同步（可选，默认仍为本地账本）。

### 新增
- Supabase RPC-only 双人同步：12 位房间码创建 / 加入，支持两人称呼、汇率、预算与账目同步。
- `supabase/schema.sql`：表、索引、RLS、`trip_create` / `trip_sync` 函数、权限收紧与 schema cache 刷新。
- `scripts/build_site.py` 读取可选的 `data/sync.json` 并注入页面；未配置时自动回退本地模式，构建日志不输出密钥。
- 同步队列、失败退避（15/30/60 秒）、12 秒轮询、`server_seq` 游标、服务端时钟校正与 LWW 冲突处理。
- `docs/同步设置.md`：注册 Supabase、跑 SQL、填配置、建房 / 加房、故障排查与隐私说明。
- `scripts/test_sync.js`：两个独立 Chrome profile + 本地 mock RPC，覆盖建房、加入、双向记账、删除墓碑、离线补传与错误房间码（12 项）。

### 说明
- 未配置同步时，「花销 → 设置」显示本地模式，所有功能照常可用。
- 同步功能需用户自己的 Supabase 项目；两台手机实测前请先按文档完成配置。
- 客户端联调已通过，但 SQL 在真实 Supabase/PostgREST 上的行为仍需首次配置后确认。

## v0.2.0 — 2026-12-09

Meetio 风格改版 + 双人花销账本（本地优先）。

### 新增
- 全新视觉系统：奶油纸底、饱和色块、几何粗体、22–32px 圆角、贴纸标签、偏移阴影、内联 SVG 图标；无外部字体 / 库。
- 五标签悬浮导航：行程 / 路线 / 花销 / 贴士 / 清单；地图与分析合并进「路线」分段控件。
- 深色模式（自动 / 浅 / 深），390×844 手机优先布局。
- 花销账本：总览、明细、结算三视图；8 个分类；JPY/HKD/USD/CNY；冻结汇率；平分 / 全付 / 自定义分摊；转账结算；预算进度；JSON / CSV / 文字导出；导入与清空。
- 记一笔 / 编辑 / 设置 / 同步 / 冲突确认弹层；底部弹层焦点陷阱、Esc 关闭、锁滚动。
- 日卡左右滑动切换日期；花销行左滑删除，5 秒撤销。
- `scripts/test_money.js`（31 项纯函数测试）、`scripts/shot.js`（CDP 截图与溢出 / console 检查）、`scripts/test_ui.js`（交互回归）。

### 修正
- 记账保存后未把新记录加入 `MONEY.expenses`，导致界面提示成功但数据不落盘；已修复并加入回归测试。

## v0.1.4 — 2026-12-09

- 按用户要求停止在工作电脑上进行 GitHub / Netlify 上传：移除本地 `origin`、撤销 GitHub CLI 授权并卸载 CLI；远端私有仓库需用户手动删除（`delete_repo` 权限不足）。
- 部署方式改为本地打包 + 个人设备自助部署；新增 `scripts/package.py`，生成源码包与 website 包到 `../交付/`。
- 新增 `web/_headers`，Netlify Drop 部署也能返回 `noindex` 响应头。
- 重写 `docs/部署.md`：Netlify Drop / CLI / 可选 GitHub 三条路径。
- 未提供任何绕过公司网络监控或合规检查的方法。

## v0.1.3 — 2026-12-09

- 支持部署到 Netlify：新增 `netlify.toml`（发布 `web/`、`noindex` 头、防 MIME 嗅探），新增 `web/robots.txt` 禁止收录。
- 模板移出发布目录：`web/template.html` → `templates/template.html`，避免模板被公开访问。
- 页面 `<head>` 增加 `noindex,nofollow`。
- 新增 `docs/部署.md`：GitHub 私有仓库 + Netlify 上线与自动部署步骤。

## v0.1.2 — 2026-12-08

- 核对东京国立博物馆年末安排：**12/26–12/31 休馆，2027/1/1 12:00–20:00 开馆**（原写“12/26–1/1 休馆”不准确）。同步修正 12/30 上野当天提示、路线分析结论与东京推荐。
- 重新生成路线分析与页面。

## v0.1.1 — 2026-12-08

- 构建时额外输出根目录 `日本行程-2026.html`，方便直接发微信/邮件到手机打开。
- README 更新手机打开方式。

## v0.1.0 — 2026-12-08

首个可用版本。

### 新增
- 从 `TravelItinerary.pdf` 提取 11 天行程，结构化到 `data/itinerary.json`。
- 27 个地点经纬度（Nominatim），含 2 个人工估算点。
- 回头路算法：逐日全排列最短路径 + 跨天重复到访检测，输出 `analysis/route_analysis.md`。
- 单文件手机页面：行程 / 地图 / 路线 / 贴士 / 清单五个标签。
- 内联 SVG 地图（全程 + 每日），按 Mercator 投影；每日附 Google Maps 导航。
- 旅途备注、行程打卡、出发清单，均存 localStorage。
- 项目文档：需求、对话、决策记录与 `CLAUDE.md` 迭代约定。

### 修正
- 行程单上的「5-18-2 Shinko, Otaru」实为**朝里川温泉**的 おたる宏楽園，不在小樽运河边；D1–D3 的交通与小樽市内路线已按此重写。
- 12/27 河口湖改为顺时针（大石公园 → 音乐之森 → 缆车），少走约 2.8 km，缆车正好看日落。

### 待办
- 见 `docs/需求记录.md` 的「待确认」清单。
