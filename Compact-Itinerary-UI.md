# JP2026 Travel Guide — Compact Itinerary UI 改版说明（v0.22.0）

> 日期：2026-12-23  
> 范围：仅调整日程页（`#days` / 日程面板）的信息架构、组件组织与视觉密度；不重构 BASE + Overlay、同步、记账、地图等底层架构。  
> 版本：`v0.22.0`（上一版 `v0.21.0`）  
> 发布状态：2026-12-23 已部署生产（部署 `dpl_HYm5eks6J55fn7cjpqm3zmYtsoFy`，线上 `version.json` = `0.22.0`，`index.html` SHA-256 `393e97da…` 与本地一致）
> 后续 v0.23.0 新增「卡片 / 简报 / 地图」三视图、行程简报与上次日期记忆，详见 [Trip-Briefing-UI.md](Trip-Briefing-UI.md)。

## 1. 改版背景

改版前的日程页采用「旅行封面 + 当天大卡」的展示型布局：

- 打开页面先看到约 255px 的深青蓝大 Hero（`JAPAN · WINTER 2026 / 27`、北海道/富士山/东京大标题、路线概览、快捷入口），首屏大部分被封面占用；
- 日期条、当天主题、实际行程被压到首屏下方，需要滚动才能看到时间线；
- Hero 同时承担封面展示、倒计时、路线摘要、快捷入口和出发前确认，展示组件与日常管理功能耦合；
- 当天大卡里再次出现大号日期、DAY 序号、主题与城市，与上方日期条和 Hero 重复。

本次改版把日程页从「展示型攻略」调整为「高效率移动端旅行管理界面」：保留 Winter Atlas 视觉语言与全部既有功能，把首屏交还给日期导航和当天行程。

## 2. 改版目标与边界

- **Mobile First / Content First**：打开即看日期与当天安排；390×844 下首屏无需滚动即可看到日期导航和至少两项主要行程。
- **不重做系统**：沿用 v0.17 设计令牌（暖白 / 浅灰底、低饱和冬季蓝、细边框、中等圆角、克制阴影），不引入框架、不改数据库 Schema、不新增外部依赖。
- **保护全部既有能力**：BASE 行程 + Overlay 补丁、AI 入口与日期上下文、DeepSeek 对话接口代码、Supabase 双人同步、记账/结算、路线地图、酒店/航班/交通订单折叠、清单、本地备注与完成态、离线单文件、底部导航与 URL hash 路由。
- **共享组件不删除**：原 Hero 拆为独立「行程总览（Trip Overview）」面板，可继续用于总览展示及未来商品化。

## 3. 信息架构

### 3.1 日程页（改版后，自上而下）

1. **Compact Trip Header**：左侧 `日本冬日旅行`，次级信息为旅行日期 + 旅行进度；右侧「行程总览 ›」；下方细进度条。当前实测高度 61px。
2. **Horizontal Date Selector**：保留 11 天横向日期条，显示实际日期、星期与选中态；选中日期自动滚动到可视区域；单个日期按钮 48px 高、最小 52px 宽。
3. **Daily Summary**：`D{n} · {city}` + 当天主题标题，右侧提供「🗺️ 地图」与「历史」入口；不再重复显示上方已展示的日期信息。
4. **Contextual Alerts（仅存在提醒时显示）**：原 Hero 里的「出发前优先确认」移入此处；当 `meta.pending` 为空或全部项已确认时，整个 `#contextAlerts` 隐藏（高度为 0），不占首屏空间。
5. **Quick Actions**：`问 AI`（按现有构建开关显示）、`快速记账`、`出发待办` 改为紧凑横向工具栏；记账 / 待办直接切换到底部对应页签。
6. **Daily Itinerary Timeline**：当天时间线卡片；移除重复的 day-hero 与「历史 / 恢复」独立工具行，收紧内边距，首屏可展示更多行程条目。
7. **既有 Bottom Navigation**：5 个页签和 `safe-area-inset-bottom` 适配保持不变。

### 3.2 独立 Trip Overview

- 原大 Hero 的封面内容（深青蓝卡片、`JAPAN · WINTER 2026 / 27`、北海道/富士山/东京标题、日期与倒计时、路线概览、分享行程、版本徽标）完整保留为独立面板 `#tab-overview`；
- 入口：Compact Trip Header 右侧「行程总览 ›」按钮；返回：面板右上角「← 返回行程」；
- 支持 hash 路由 `#overview`，直接刷新或返回该 hash 可打开总览；
- 快捷操作与出发前确认不再放在 Hero 内，避免与日程页重复；对应功能在日程页工具栏 / 上下文提醒中保留。

### 3.3 日期定位逻辑

- 使用 `Intl.DateTimeFormat` 按 **Asia/Tokyo** 计算「今天」，不依赖设备本地时区；提供固定 UTC+9 兜底。
- **出发前**：默认 D1（2026-12-24），显示距出发天数；
- **旅行期间**：首次进入默认定位到东京当天（例如 12/25 → D2）；
- **旅行结束后**：默认最后一天（D11）；总览仍可单独打开；
- **手动选择保护**：默认定位只在启动 `initHero()` 时设置一次。用户点击日期条、前后一天或搜索跳转后，`state.day` 由 `renderDay(i)` 维护；普通重渲染、同步重算、提醒刷新都不会强制覆盖手动选择。
- 顶部进度条按实际旅行进度显示（行前 0%，旅行中按天递增，结束后 100%）。

## 4. 组件调整

| 组件 | 改版前 | 改版后 |
|---|---|---|
| Hero | 日程页顶部常驻大封面，同时承载快捷入口、待办提醒 | 日程页移除；拆成独立 `#tab-overview` 面板，入口在紧凑页头 |
| 页头 | 约 255px 深青蓝大卡 | 61px 紧凑页头：标题 + 日期/进度 + 细进度条 + 总览按钮；无大封面图 |
| 日期条 | 位于 Hero / 确认卡之后；点击后按固定系数滚动 | 移到页头下方首位；保留 11 天；`scrollActiveDayIntoView()` 将选中项滚动到中间；选中态使用当日配色 |
| 当日摘要 | 当天卡片内的大号 `01` + `DAY 1 / 11` + 日期 + 城市 + 标题 | 独立紧凑 `#daySummary`：`D1 · 小樽` + 主题标题 + 地图/历史按钮；避免重复日期 |
| 出发前确认 | 卡片挂在 Hero 下方 | 移入 `#contextAlerts`，位于摘要与快捷操作之间；无提醒或全部完成时整体隐藏 |
| 快捷操作 | 3 列半透明按钮嵌在深色 Hero 内 | 横向紧凑工具栏（白底细边框）；按钮最小高度 44px；保留原 ID 与事件绑定 |
| 历史 / 恢复 | 当天卡片内「历史 / 恢复 · 待同步 N」独立行 | 收进当日摘要右侧「历史」按钮（有待同步时显示数量） |
| 当天卡片 | 包含 day-hero + day-tools + 时间线 | 只保留时间线、酒店/订单折叠、贴士、能见度入口、前后一天导航、备注；无重复大标题 |
| Trip Overview | 无 | 独立面板，完整保留原 Hero 视觉与分享 / 倒计时 / 版本功能 |

### 4.1 保留的功能绑定

- `#quickAgent`、`#quickMoney`、`#quickCheck` 保留原 ID；`initCopilot()` 事件绑定不变；`openCopilot()` 在日程页继续把 `state.day` 写入 `AGENT_TARGET_DAY`，`opts.day` 优先。
- `#priorityCard`、`#pendingCount`、`#pendingList`、`[data-preconf]` 保留，`setPreconf()` 与双人同步逻辑不变；新增容器显隐控制。
- `#shareBtn`、`#countdown`、`#appVersion`、`#appVersionFoot` 保留在总览 Hero / 页脚中。
- 当天卡片的编辑、完成勾选、订单折叠、地图链接、fuji-san.info 能见度入口、`data-nav` 前后一天、备注本地保存、左右滑动切换日期、`[data-itin-history]` 均保留。
- `#dayStrip` 的 `data-day` 点击协议、11 个日期按钮和 `#dayView .day-card` 结构保持，现有回归测试可直接复用。

## 5. 设计规范

- **设计令牌**：复用 `--color-primary:#284A60`、`--color-bg:#F6F7F5`、`--color-surface:#FFFFFF`、`--color-border:#E5E9ED`、`--color-text:#26333D`、`--color-text-secondary:#64748B`、`--radius-md/lg`、`--shadow-card`；深色主题沿用既有变量映射。
- **背景与层次**：日程页以暖白为主背景；页头与卡片使用表面白 + 1px 细边框；移除日程页卡片的额外阴影（不再叠加老样式 `--shadow`），减少装饰。
- **页头**：标题 16px / 800；次级信息 10px；进度条 3px、主色填充；总览按钮 44px 高、细边框、主色文字。
- **日期选择**：日期按钮最小 52×48px，圆角 `--radius-md`，日期 12px、星期 9px；选中态使用当天日期配色（如 D3 绿色）白字；横向滚动隐藏滚动条，sticky 吸顶带半透明模糊背景。
- **当日摘要**：`D{n} · 城市` 10px 800 大写视觉；主题 17px / 800，最多两行（`-webkit-line-clamp:2`）；说明按钮 44px 高，地图使用主色描边强调。
- **提醒区**：保留 `details` 可展开结构，summary 最小高度 44px；全部完成后容器 `hidden`，无占位。
- **快捷工具栏**：flex 三等分（AI 关闭时两项自动撑满），按钮 44px 高、11.5px 字重 700，图标用主色。
- **时间线**：卡片圆角 `--radius-lg`；内边距 13px / 14px；条目纵向间距 15px；标题 14px、说明 12.5px / 1.55 行高。
- **响应式验证**：375px / 390px / 430px 均无横向溢出、无文本与按钮重叠；日期条和快捷按钮触控尺寸 ≥44px；底部导航沿用 `env(safe-area-inset-bottom)`。

## 6. 修改文件清单

| 文件 | 变更 |
|---|---|
| `templates/template.html` | 重构日程页 DOM 顺序；新增紧凑页头 / 摘要 / 提醒容器 / 快捷工具栏样式；紧凑页头与总览面板事件；`renderDay()` 拆分摘要与时间线；`renderStrip()` 增强无障碍属性与自动居中；`initHero()` 改为 Asia/Tokyo 日期定位并写入页头进度；`renderPendingCard()` 控制提醒容器显隐；`parseHash()` 支持 `#overview` |
| `data/itinerary.json` | 仅更新 `meta.version` 为 `0.22.0` 与 `meta.updated`；行程内容、订单、待确认项未改动 |
| `web/index.html`、`日本行程-2026.html`、`web/version.json` | 由 `python3 scripts/build_site.py` 重新生成（两份 HTML 同步、单文件离线可用） |
| `analysis/route_analysis.json`、`analysis/route_analysis.md` | 由 `python3 scripts/analyze_route.py` 重新生成，路线结果与 v0.21.0 一致（691.5 km / 675.4 km） |
| `Compact-Itinerary-UI.md` | 本说明文档 |
| `docs/assets/compact-itinerary-ui/*.png` | 改版前后手机端截图（375 / 390 / 430 及总览） |
| `CHANGELOG.md`、`docs/需求记录.md`、`docs/决策记录.md`、`docs/对话记录.md` | 版本记录、需求 R88、决策与对话归档 |

> 未改动 `scripts/` 构建脚本、Supabase migration、Agent 服务、`data/places.json`、`data/guide.json`。

## 7. 测试结果

### 7.1 构建与既有回归

| 测试 | 结果 | 说明 |
|---|---|---|
| `python3 scripts/analyze_route.py` | 通过 | 计划 691.5 km / 最短 675.4 km / 可省 16.1 km；11 天输出与上一版一致 |
| `python3 scripts/build_site.py` | 通过 | 输出 `web/index.html`（701 KB，11 天 / 39 个地点）与根目录单文件 HTML；`web/version.json` = `0.22.0` |
| `scripts/test_money.js` | **36/36 通过** | 记账、货币、结算、持久化 |
| `scripts/test_agent_server.js` | **26/26 通过** | Agent 服务端与工具逻辑 |
| `scripts/test_agent_harness.mjs` | **26/26 通过** | Agent Harness 逻辑 |
| `scripts/test_ui.js`（无头 Chromium 390×844） | **21/21 通过** | hash 路由、记账、XSS、删除撤销、断网打开根目录单文件 HTML（含 1 个 `#dayView .day-card`、11 个日期按钮、5 个底部页签） |
| `scripts/test_sync.js`（双浏览器 + 本地 mock Supabase） | **14/14 通过** | 建房/加入、双向同步、删除墓碑、离线队列、记忆与行程调整同步、错误处理 |

> 说明：`scripts/test_copilot.js` 为旧版开发脚本，仍断言「出发前确认 5 项」且默认 AI 已开启；当前数据为 2 项待确认，且 `scripts/build_site.py` 的 `AI_ENABLED = False` 会按既有开关隐藏 AI 入口，因此该脚本在改版前基线即不适用，本次未将其作为通过项。AI 日期上下文另行用临时开启 AI 的构建验证（见 7.2）。

### 7.2 Compact Itinerary UI 专项验证（headless Chromium / Playwright）

专项脚本共 **39/39 通过**，覆盖：

- 375×812、390×844、430×932：无横向溢出；页头高度 61px（52–64px）；日期按钮最小 52×48px；快捷按钮 ≥44px；摘要与操作区不重叠；日程页无大 Hero；首屏可见行程项 ≥2（实测 375 / 390 为 4 项，430 为 5 项）。
- 日期定位（通过 mock `Date` 验证 Asia/Tokyo 行为）：
  - `2026-12-23T14:00Z`（东京 12/23 23:00）→ D1，显示「距出发 1 天」，进度 0%；
  - `2026-12-23T16:00Z`（UTC 仍 12/23，东京已 12/24 01:00）→ D1，显示「旅途第 1 天」，进度 9%；
  - `2026-12-24T16:30Z`（东京 12/25 01:30）→ D2，选中 12/25，进度 18%；
  - `2027-01-04T03:00Z`（旅行结束后）→ D11，显示「行程已结束」，进度 100%。
- 点击 12/29（索引 5）→ 摘要更新为 `D6`、选中态与标题同步；连续调用 `renderDay`、`renderPendingCard`、`rebuildDays` 后再渲染，`state.day` 仍为 5（手动选择不被覆盖）。
- 展开「出发前优先确认」并逐项勾选完成后，`#contextAlerts.hidden === true`、高度 0；快捷操作上移，不再占首屏。
- 快速记账 / 出发待办分别切换至 `money` / `check` 页签；总览按钮打开 `#overview`，Hero 可见、紧凑页头隐藏、`#shareBtn` 可用；返回后回到日程页；点击 D11 自动横向滚动到可视区；路线地图页仍正常渲染且紧凑页头隐藏；全程无 JS 异常。
- AI 上下文：临时将构建中的 `AI_ENABLED` 替换为 `true` 加载测试页，快捷栏显示 3 项；切到索引 4（12/29）后点「问 AI」，弹层打开、5 个页签存在、`AGENT_TARGET_DAY === 4` 且 `state.day === 4`。正式构建仍按开关隐藏 AI 入口。

### 7.3 截图生成环境

- 使用无头 Chromium（Playwright）以 2x deviceScaleFactor 截图；为了正确渲染中文与 Emoji，本地临时下载了 Noto Sans CJK 与 Noto Color Emoji 字体，未修改应用依赖或页面字体声明。
- 未在真实 iPhone Safari / PWA 独立模式上做人工测试；已有 `viewport-fit=cover` 与安全区变量保持不变。

## 8. 改版前后截图

### 8.1 390×844 首屏对比（改版前 → 改版后）

| 改版前（v0.21.0） | 改版后（v0.22.0） |
|---|---|
| ![改版前 390×844](docs/assets/compact-itinerary-ui/before-390x844.png) | ![改版后 390×844](docs/assets/compact-itinerary-ui/after-390x844.png) |

- 改版前：首屏被大 Hero 与重复的 day-hero 占据，实际时间线只露出 2 项左右；
- 改版后：首屏依次可见紧凑页头、日期条、D1 摘要、出发前确认、快捷工具栏与 4 项时间线；信息密度明显提升。

### 8.2 改版后：12/26（D3 · 河口湖，内容最密一天）

![改版后 390×844 D3](docs/assets/compact-itinerary-ui/after-390x844-d3.png)

### 8.3 375px 与 430px 适配

| 375×812（D3） | 430×932（D3） |
|---|---|
| ![375×812](docs/assets/compact-itinerary-ui/after-375x812-d3.png) | ![430×932](docs/assets/compact-itinerary-ui/after-430x932-d3.png) |

### 8.4 独立 Trip Overview（原 Hero）

![行程总览 390×844](docs/assets/compact-itinerary-ui/after-390x844-overview.png)

## 9. 已知问题及后续优化方向

1. **Contextual Alerts 目前只接入 `meta.pending`**：未确认交通、行程冲突、天气预警等还没有独立提醒数据源。后续可把这些来源汇总为统一的告警数组，再按优先级渲染；仍保持「零提醒不占位」。
2. **AI 入口受既有构建开关控制**：当前 `scripts/build_site.py` 中 `AI_ENABLED = False`，正式页面不显示「问 AI」按钮；代码、事件与日期上下文已保留并验证，待后端重新启用时在快捷栏中自动恢复（三项均分）。
3. **旧版 `scripts/test_copilot.js` 已过期**：其「5 项待确认」和默认开启 AI 的假设与当前数据/开关不符，需要单独重写或归档，不应与本次 UI 回归混淆。
4. **Trip Overview 的内容较克制**：目前主要保留原 Hero 封面、倒计时、路线、分享与版本徽标；若未来要商品化，可补充「查看路线地图 / 打开出发清单」等低干扰入口。
5. **摘要标题可能占两行**：为保证首屏密度已限制为两行省略；若后续行程标题更长，建议在 `data/itinerary.json` 中增加独立的短 `theme` 字段，而不是继续压缩字号。
6. **页头进度在页面打开时计算**：长时间停留在页面跨过东京时间零点时不会自动跨天，刷新或重新进入后按新日期修正；后续可在 `visibilitychange` 时按需重算（且不影响用户已手动选择的日期）。
7. **真机验收**：建议在 iPhone Safari 与 Android Chrome 各打开一次，确认安全区、地址栏伸缩与触控滚动体验；发布前如发现系统字体差异，可再微调页头次级信息字号。
