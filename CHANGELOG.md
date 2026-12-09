# Changelog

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
