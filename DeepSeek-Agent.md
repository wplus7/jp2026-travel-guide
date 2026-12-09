# Japan Trip Agent：DeepSeek API 与长期记忆系统

> 2026-12-09 对话方案存档 · V4 规划阶段 · 基于 V3 双人旅行手账

**Your Journey. Your Memory. Your Agent.**

目标：将现有旅行攻略升级为有记忆、能搜索、能规划、能执行受控操作的双人 AI 旅行管家。DeepSeek 是可替换的大脑，Supabase 保存事实及记忆，PWA 提供移动端界面。关闭网页或换设备后仍可读取已保存的信息（需完成登录及同步部署）。

> 存档说明：本文保留上一轮回答的主要内容、数据和设计，交互控件改为静态示意图及公式。模型名称、价格与能力为上一轮回答所述的历史快照，本次未重新联网核实，部署前须查阅官方文档。所有界面、记忆与行程示例均非实际运行结果。

## 1. DeepSeek 是否适合旅行 Agent？

上一轮回答所述模型能力如下：

| 能力 | DeepSeek Flash | DeepSeek V4 Pro |
|---|---|---|
| 日常对话、深度推理 | 支持 | 支持 |
| Function Calling、JSON 输出 | 支持 | 支持 |
| 图片理解 | 支持 | 不支持 |
| 上下文长度 | 100万 Token | 100万 Token |
| 长期记忆 | 自建 | 自建 |
| 推荐用途 | 日常旅行助手 | 复杂行程决策 |

采用 Flash 为主、Pro 为辅的策略：普通记账、问答、记忆提取及简单修改使用 Flash；航班延误、跨城市行程重排等复杂任务按需使用 Pro。联网搜索、网页读取能力须根据实际模型及 API 格式核实；若不支持则通过外部搜索工具实现。

官方文档：https://api-docs.deepseek.com/zh-cn/

## 2. 五层记忆系统

DeepSeek API 不应被视为永久记忆服务；应用每次调用时主动提供相关上下文。

![五层记忆体系](assets/memory-layers.svg)

| 类型 | 示例 |
|---|---|
| 工作记忆 | 刚才讨论过今晚去哪里吃饭 |
| 长期记忆 | 两人喜欢游戏厅、自然风光、温泉、甜品及美酒 |
| 情景记忆 | 12月25日在小樽吃过海鲜丼、喜欢某家甜品店（示例） |
| 程序记忆 | 已付款项目不可随意修改，避免重复推荐已去过的景点 |
| 事实数据库 | 12月28日13:10—14:55巴士已购票 |

订单等事实直接读取数据库，而不是依赖模型回忆。

## 3. 记忆系统如何运作？

示例：用户在小樽表示喜欢安静、有氛围的居酒屋，不喜欢排队超过30分钟。系统提取记忆建议，保存来源及确认状态。数天后在新宿询问晚餐时，Agent 检索这些偏好，优先推荐符合条件的餐厅。此处饮食偏好仅为假设，未经用户确认。

![记忆写入与读取流程](assets/memory-flow.svg)

提供独立记忆管理页，可查看、编辑、删除、禁用记忆，并决定是否与旅伴共享。用户明确陈述优先于 AI 推断；不需要每次发送全部聊天记录。

## 4. 是否需要向量数据库、RAG、Mem0？

| 技术 | 建议 |
|---|---|
| PostgreSQL / JSONB | 第一版存储行程、订单及灵活偏好 |
| RAG | 推荐，检索历史记忆及攻略 |
| pgvector / Embedding | 后期加入语义搜索，需另选向量模型 |
| Mem0 | 可选的记忆管理框架 |
| LangChain / LangGraph | 初期不需要，复杂流程时再考虑 |
| MCP | 后续标准化外部工具接入 |

先采用标签、日期、关键词检索，降低开发及运营成本。

## 5. Agent 系统架构

![系统架构](assets/architecture.svg)

DeepSeek 模型层可替换为 Gemini、OpenAI、Claude 等；网页、记忆与数据库不必重写。由编排器负责工具调用、权限校验、上下文构建、修改确认及调用限制。

## 6. 六种 Agent 技能

初期采用单一主 Agent 加六种技能，而非多个模型反复对话。

| 技能 | 职责 |
|---|---|
| Memory | 记忆提取、偏好学习、经历检索 |
| Planner | 动态调整行程、处理突发情况 |
| Research | 搜索美食、攻略、活动、营业信息 |
| Finance | 自然语言记账、双人分账、预算分析 |
| Transport | 查询路线、交通时间、已购车票 |
| Journal | 整理旅行日记及每日回顾 |

## 7. AI 记忆管理页面

![记忆中心示意](assets/memory-center.svg)

| 记录 | 来源 | 状态 |
|---|---|---|
| 游戏、自然、温泉、美食美酒甜品、伴手礼 | 用户明确提供 | 共享偏好 |
| 12月28日河口湖→新宿 13:10—14:55 | 用户明确提供 | 已购、锁定 |
| 12月31日入住筑地，1月3日退房 | 原始计划 | 已付款住宿 |
| 优先双人体验，不追求打卡数量 | 建议规则 | 待用户调整 |
| 喜欢安静居酒屋，避免排队超过30分钟 | 假设示例 | 未启用 |

订单应由订单模块管理，不作为普通记忆随意删除。支持导出 JSON。

## 8. 实际工作流程

12月28日上午用户提出：「今天富士山天气很好，下午13:10要坐巴士去新宿，上午有什么适合两个人玩的？想吃甜品，不要太赶。」

1. 识别日期、位置、双人活动需求与时间限制。
2. 检索自然风光、甜品及轻松体验偏好。
3. 读取锁定车票，建议12:45前抵达乘车点。
4. 查询天气、能见度、咖啡店及交通路线。
5. 根据营业时间、交通缓冲及预算生成方案。
6. 展示修改前后差异，由用户确认。
7. 写入行程、同步旅伴并记录修改原因，支持撤销。

## 9. API 成本分析

上一轮回答所列价格快照（美元/百万 Token，未重新核实）：

| 计费 | Flash 非高峰 | Flash 高峰 | Pro 非高峰 | Pro 高峰 |
|---|---:|---:|---:|---:|
| 输入缓存命中 | 0.003 | 0.006 | 0.022 | 0.044 |
| 输入未命中 | 0.15 | 0.30 | 0.66 | 1.32 |
| 输出 | 0.60 | 1.20 | 1.98 | 3.96 |

缓存与长期记忆不同。重复上下文前缀可能获得缓存优惠。

### 原交互成本模拟器的静态存档

默认参数：每天40次 API 请求、11天、每次输入8000 Token、输出1500 Token、Pro 占10%、缓存命中40%、按高峰价格计算。

公式：模型费用 = 请求数 × 模型使用比例 × [输入 Token × (命中率 × 命中单价 + 未命中率 × 未命中单价) + 输出 Token × 输出单价] / 1,000,000。

![成本示意](assets/cost.svg)

| 服务 | 初始预算 |
|---|---|
| DeepSeek API | US$5–10 |
| Supabase | 可从免费方案开始 |
| Vercel / Cloudflare | 可从免费方案开始 |
| Open-Meteo | 符合免费条件时为0 |
| Google Maps 导航跳转 | 无需自行调用付费路线 API |
| 实际地点及路线查询 | 按所选服务收费 |
| 域名 | 可选 |
| Embedding | 初期不接入 |

建议初始模型及后端预算约10美元，并非费用上限保证。工具调用、推理 Token、搜索、记忆提取及图片存储均可能增加费用。

## 10. 数据库设计

| 表 | 用途 |
|---|---|
| users | 用户身份及设置 |
| trips | 旅行基本信息 |
| trip_members | 成员及访问权限 |
| itinerary_days | 每日行程 |
| activities | 活动及时间 |
| bookings | 机票、酒店、巴士、门票 |
| expenses | 消费记录 |
| expense_splits | 分摊明细 |
| conversations | 会话 |
| messages | 对话历史 |
| memories | 长期记忆及偏好 |
| memory_summaries | 对话摘要 |
| agent_runs | Agent 执行记录 |
| tool_calls | 工具调用记录 |
| change_history | 修改及撤销记录 |
| saved_places | 收藏地点及攻略 |
| travel_journal | 旅行日记 |

记忆数据示例：

```json
{
  "type": "preference",
  "scope": "trip_shared",
  "category": "activity",
  "content": "喜欢双人游戏体验及自然风光",
  "source": "explicit_user_statement",
  "status": "confirmed",
  "priority": "high",
  "active": true
}
```

## 11. App 页面设计

![首页概念设计](assets/app-home.svg)

| 导航 | 功能 |
|---|---|
| 首页 Home | 今日仪表盘、天气、预约及提醒 |
| 行程 Trip | 每日计划、地图、动态修改、活动收藏 |
| AI Agent | 对话、联网搜索、执行任务 |
| 账本 Wallet | 多人记账、预算、分账、结算 |
| 我的 Profile | 记忆、偏好、清单、API 设置 |

初期可用手机系统语音输入完成自然语言记账，无需单独购买语音 API。

## 12. 离线及安全

| 功能 | 离线 |
|---|---|
| 保存的行程、酒店、车票 | 支持 |
| 手动记账、打卡、备注 | 支持 |
| 本地缓存记忆 | 支持 |
| DeepSeek 对话、实时搜索及天气 | 不支持 |
| 多设备同步 | 恢复网络后执行 |

IndexedDB 保存本地数据，Service Worker 缓存网页资源。安全要求：

- API Key 仅存放后端环境变量。
- Supabase Auth 与行级权限实现用户隔离。
- 私人聊天记忆和共享记忆分离。
- 不发送护照号码、银行卡及不必要个人资料。
- AI 只能调用授权函数，不直接执行任意 SQL。
- 行程修改须版本检查、确认及撤销。
- 记账须幂等，分摊及汇率由确定性程序计算。
- 限制 API 次数、费用及工具调用循环。

## 13. 技术选型

| 模块 | 方案 |
|---|---|
| 前端 | React + TypeScript + Vite |
| UI | Tailwind CSS，延续 V3 风格 |
| 移动端 | PWA |
| 本地存储 | IndexedDB |
| 后端 | Supabase Edge Functions |
| 数据库 | PostgreSQL |
| 登录、同步 | Supabase Auth / Realtime |
| AI | DeepSeek Flash / V4 Pro（以实际可用模型为准） |
| 编排与记忆 | 自建轻量 Tool Calling 循环 / Memory Store |
| 语义搜索 | 后期 pgvector |
| 天气 | Open-Meteo |
| 地图 | Leaflet / OpenStreetMap + Google Maps 导航 |
| 部署 | Vercel |
| 版本管理 | GitHub |

## 14. 项目文件结构

```text
japan-trip-agent/
├── src/
│   ├── pages/
│   ├── components/
│   ├── agent/
│   ├── memory/
│   ├── services/
│   ├── stores/
│   └── data/
├── supabase/
│   ├── functions/
│   ├── migrations/
│   └── seed.sql
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── AGENT.md
│   ├── MEMORY.md
│   ├── API.md
│   ├── DEPLOY.md
│   └── CHANGELOG.md
├── .env.example
├── README.md
├── package.json
└── vite.config.ts
```

## 15. 开发路线

![版本路线图](assets/roadmap.svg)

| 版本 | 内容 |
|---|---|
| V4.0 Agent Foundation | 迁移 V3 行程、地图、多人账本及五大主题；行程编辑、订单锁定、PWA |
| V4.1 DeepSeek Integration | 流式对话、双模型、Tool Calling、自然语言记账、修改方案 |
| V4.2 Memory System | 自动提取、历史摘要、检索、管理、私人及共享记忆 |
| V4.3 Travel Intelligence | 搜索、天气、路线、活动、小红书公开攻略及收藏 |
| V5.0 Collaborative Agent | 双人登录、共享行程、同步账本、修改历史、云端记忆、离线恢复 |
| V6.0 Personal Travel OS | 多次旅行、跨旅行记忆、自动规划、历史及回忆手账 |

12月24日出发前优先 V4.0–V4.2 的稳定性；身份验证和数据隔离从第一版后端开始设计。

## 16. 最终建议

将项目定位为可复用的私人旅行 Agent，而非仅服务于11天日本旅行。之后去其他国家时创建新的旅行项目，导入订单，结合过去偏好进行规划，同时隔离各旅行的账本、订单及临时偏好。

核心：DeepSeek + 持久化记忆 + 双人共享 PWA + 自有数据库 + 低成本模块化设计。初始 AI 预算 US$5–10。

下一阶段交付建议：V4.0 项目源码、PRD.md、ARCHITECTURE.md、AGENT.md、MEMORY.md、API.md、DEPLOY.md、CHANGELOG.md。

**当前状态**：方案设计，尚未修改 V3 源码、实际调用 DeepSeek API 或部署数据库。小红书全文搜索仍受数据访问限制。图片为依据原回答重绘的静态示意，而非原聊天界面截图；交互模拟器不在 Markdown 中运行。
