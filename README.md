# 日本行程 2026 · 北海道—富士山—东京

王嘉琪 2026/12/24 – 2027/01/03 的 11 天行程。手机优先、离线可用的单文件网页，含每日安排、地图示意、回头路分析、注意事项和出发清单。

## 30 秒打开

- **手机**：把项目根目录的 `日本行程-2026.html` 发到微信「文件传输助手」/ 邮件 / AirDrop，用手机浏览器打开。
  - iPhone Safari：分享 → 添加到主屏幕
  - Android Chrome：菜单 → 添加到主屏幕
- **在线版**：在个人设备上按 `docs/部署.md` 自行部署到 Netlify，得到一个固定网址。
- **电脑预览**：双击 `web/index.html`，或
  ```bash
  cd web && python -m http.server 8000
  # 手机同 Wi-Fi 访问 http://<电脑IP>:8000/
  ```
- 页面无外部依赖，飞行模式也能看；备注、打卡、清单勾选存在浏览器本机。

## 页面里有什么

| 标签 | 内容 |
|---|---|
| 行程 | 11 天逐日时间线、交通、酒店、当天提示；可打卡、写备注 |
| 地图 | 全程路线 + 每日局部图，按真实经纬度投影；附 Google Maps 导航 |
| 路线 | 每日计划路程 vs 最短路径、顺路度、7 条人工调整建议 |
| 贴士 | 天气穿衣、交通、支付免税、年末年始、迪士尼、温泉、紧急电话等 10 类 |
| 清单 | 33 项出发清单，勾选自动保存 |

## 目录

```
data/itinerary.json     行程主数据（唯一事实来源）
data/places.json        27 个地点经纬度（OSM Nominatim，2 个人工估算）
data/guide.json         贴士、清单、雨天备选
scripts/geocode.py      地理编码（缓存到 data/）
scripts/analyze_route.py 回头路分析 → analysis/
scripts/build_site.py   注入数据 → web/index.html
templates/template.html 页面模板（改样式/交互改这里）
web/index.html          生成物，Netlify 发布目录
web/_headers            Netlify 响应头（禁止收录）
netlify.toml            Netlify 发布配置（publish=web）
scripts/package.py      打包源码 zip 与 website zip → ../交付/
analysis/route_analysis.md  路线分析报告
docs/                   需求、对话、决策记录
```

## 迭代流程

```bash
# 1. 修改 data/itinerary.json 或 data/guide.json
# 2. 重新计算与生成
python scripts/analyze_route.py
python scripts/build_site.py
# 3. 记录 + 提交
#    更新 CHANGELOG.md、docs/需求记录.md、docs/对话记录.md
git add -A && git commit -m "feat: ..."
```

版本号在 `data/itinerary.json` 的 `meta.version`，遵循语义化版本；每个可用节点打 tag（当前 `v0.1.4`）。

## 数据与免责

- 坐标 © OpenStreetMap contributors，ODbL 许可。
- 价格为 2026 年参考值，航班时刻、门票、休馆日以官方为准。
- 本页是私人行程工具，未放入护照、银行流水等签证材料。

## 已知待确认

- JL502 新千岁→羽田的起降时间（行程单未写）
- UO857 成田航站楼
- 12/26 羽田→河口湖、12/28 河口湖→新宿巴士是否已订
- 迪士尼 1/1、1/2 指定日期票
- 1/3 04:45 出租车
