# MAP_DESIGN · 冬日浅色路线地图（v0.14.0-preview.1）

本文记录 2026-12-11 预览分支 `preview/winter-atlas` 的地图设计、实现边界与回滚方式。地图版本为 `0.14.0-preview.1`，已按用户授权部署到个人 Vercel 供手机测试；`0.14.1` 只更新机票 / 巴士数据与行李贴士，未改地图渲染层。

## 1. 目标

- 真实地理信息 + 精致旅行手账：浅米白陆地、淡蓝水域、低饱和植被、富士紫路线。
- 手机优先：首屏尽量给地图，标题只占一行；不堆叠多层厚卡片。
- 方向感弱的人也能一眼识别：城市 / 区域、当日路线、到访顺序、交通方式。
- 保留单文件 HTML、Leaflet 内联、离线回退、区域快捷定位、Google Maps 停靠点链接。

## 2. 数据与底图

| 项目 | 取值 |
|---|---|
| 地图库 | Leaflet 1.9.4（内联） |
| 聚合 | Leaflet.markercluster 1.5.3（内联） |
| 日本底图 | 国土地理院 `https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png`，z5–18 |
| 兜底底图 | OpenStreetMap 标准瓦片，仅作全球兜底 / 日本境外 |
| 署名 | `© OpenStreetMap, 国土地理院`，地图内常驻；页脚注明「底图 / 连线为行程示意」 |
| 许可 | 国土地理院瓦片按其使用条款署名使用；OSM 数据 ODbL、瓦片遵守 OSMF Tile Usage Policy。个人非商业行程页，未批量下载或离线缓存瓦片 |

实现要点：

- 不再按 zoom 切换 `std` / `pale` 两套日本瓦片，统一 `pale`，避免低倍黄绿地形抢占视线。
- OSM 作为底层兜底，GSI 在其上；两层都监听 `tileload` / `tileerror`。
- 只对 `.leaflet-tile-pane` 应用滤镜，不作用于路线、标记、文字：
  `filter: saturate(.45) brightness(1.1) contrast(.88) sepia(.05)`。

## 3. 设计 tokens（实际使用）

| Token | 值 | 用途 |
|---|---|---|
| `land` | `#F5F3ED` | 地图容器 / 加载底色 |
| `water` | 由 GSI pale + 滤镜呈现（约 `#BEDBEC`） | 海 / 湖 |
| `ink` | `#34434D` | 主要文字 |
| `muted` | `#78858C` | 次要文字 |
| `route` | `#6355C7` | 富士紫主路线 |
| `routeCasing` | `#FFFFFF` | 路线白色外描边 |
| `visited` | `#37846C` | 在线状态点 / 部分标记 |
| `skipped` | `#969DA6` | 离线状态点 |
| 地面线 | 白描边 9px + 紫线 5px | 地面交通 |
| 航班线 | 白描边 7px + 紫虚线 3.5px | 航段示意 |
| 图钉 | 26px 圆，白边 2.5px | 到访顺序 |
| 聚合胶囊 | 34px 高，白底紫边，`地名 + ×数量` | 低倍聚合 |
| 地名标签 | 10px，白底圆角，图钉上方 | 主要站点 |

颜色是视觉参数，不代表任何供应商样式的官方值。

## 4. 地图分级与每层内容

| 视图 | 典型 zoom | 内容 |
|---|---|---|
| 国家 / 全程 | 5.5–7 | 日本列岛、航段虚线、城市级聚合胶囊；不显示全部 POI |
| 区域 | 8–11 | 北海道 / 富士山 / 东京快捷定位；城市与主要景点 |
| 每日 | 11–14 | 编号图钉 + 地名、当天路线、距离胶囊、酒店往返 |
| 街道 | 15+ | 车站 / 街区细节；聚合在 z16 关闭 |

聚合规则：

- `maxClusterRadius = zoom < 7 ? 90 : 44`。全国尺度下东京与河口湖相距约 32–64 CSS px，宽胶囊必然重叠，因此合并成一个 `东京·河口湖 ×4`；点一下放大后拆分。
- 胶囊名称按子标记的行程顺序列出最多两个区域名，例如 `小樽·新千岁 ×2`；数量用 `×` 明确表示地点数，不与到访序号混淆。
- 聚合半径只影响标记的屏幕聚合，不改变经纬度、路线或停靠点数据。

## 5. 路线与标签策略

- 路线是停靠点之间的连线，不是逐路口导航；Google Maps 链接只作为导航入口。
- 真实底图上只画「点到点」关系；航班虚线明确标注为示意，不冒充真实航迹。
- 单日距离胶囊最多显示「航班 + 当天最长一段地面」；全程只显示航班。其余距离 / 时间通过图钉弹窗查看。
- 地名标签固定放在图钉上方；`resolveMapCollisions()` 在 fit、`zoomend`、`moveend` 后测量 DOM 矩形，隐藏与聚合胶囊或其他图钉冲突的低优先级标签。
- 聚合胶囊、图钉、标签的尺寸按 CSS px 固定，缩放时 Leaflet 重新布局，不随 zoom 放大。

## 6. 状态机与回退

```
MAP_MODE: tiles | fallback
MAP_FALLBACK_REASON: '' | offline-init | offline | tile-error | manual | no-leaflet
```

| 状态 | 按钮文案 | 触发 |
|---|---|---|
| 在线瓦片 | `在线底图`（绿点） | `tileload` 成功，provider = 国土地理院 / OpenStreetMap |
| 瓦片失败 | `底图加载失败 · 重试`（红点） | 连续 12 次 `tileerror` |
| 断网 | `离线 · 无网络`（灰点） | 页面初始化 `navigator.onLine === false`，或 `offline` 事件 |
| 手动离线 | `离线示意图`（灰点） | 用户点击状态按钮 |
| 无 Leaflet | `离线示意图` | 脚本 / 初始化失败 |

- `online` 事件仅在 `offline-init` / `offline` 状态下自动重试；`tile-error` 需用户点击重试。
- `window.__atlasDebug()` 输出 `mode / provider / fallbackReason / tileOk / tileErrors / lastSuccessfulLoad`，不包含任何密钥。
- 离线回退仍是内置 SVG 示意图（真实经纬度投影 + 固定尺寸标记），不伪造底图。

## 7. 移动端布局（390×844 / 430×932）

| 指标 | 390×844 改动前 | 390×844 现在 | 430×932 现在 |
|---|---|---|---|
| 路线标题卡 | 93.6px | 48px | 48px |
| 单日地图顶部 | 323.5px | 215px | 215px |
| 单日地图高度 | 340px | 490px | 540px |
| 全程地图顶部 | 343.3px | 252px | 252px |
| 全程地图高度 | 430px | 523px | 578px |

- 地图高度按 `visualViewport` 计算：单日 `clamp(380, vh*0.58, 540)`，全程 `clamp(430, vh*0.62, 580)`。
- 地图卡片外边距 8–10px、圆角 18px、阴影弱化；标题、分段切换、日期条逐层压缩。
- AI 悬浮按钮在路线页隐藏，避免遮挡署名 / 图例 / 图钉。
- `map-mode` 状态按钮固定在左上，触控区域 ≥ 44px；缩放 / 复位按钮在右下。

## 8. 已知取舍与未完成项

- **东京 / 河口湖全国合并**：为了不出现两个宽胶囊叠在一起，z<7 合并成一个胶囊，点开后拆分。全国视图不能同时显示两个独立胶囊。
- **标签隐藏**：发生碰撞时优先隐藏地名标签，不移动真实点位；被隐藏的站点仍可通过图钉弹窗和下方停靠点清单查看。
- **离线 SVG**：东京圈密集点位仍可能显得拥挤；离线图支持放大 / 拖动，但不是真实底图。
- **Safari / PWA**：未在真实 iPhone 验证。`safaridriver` 16.4 会话创建被系统拒绝（Safari 未开启「允许远程自动化」）；页面没有 Service Worker / manifest，添加到主屏幕可全屏打开，但不保证离线启动。
- **路线真实性**：仍为点对点连线，未接入 OSRM / 铁路路由；距离来自行程数据与订单，不冒充导航里程。

## 9. 测试与截图

- 真实浏览器：Chrome 158 headless + CDP，390×844、430×932、1280×900。
- 视图：全程、D1–D11、北海道 / 富士山 / 东京快捷定位。
- 截图：`docs/preview/winter-atlas/`（`before-390-*`、`after-390-*`、`after-430-*`、`after-offline / tileerror / retry`）。
- 详细结果、失败项与数据核对见 `TEST_REPORT.md`。

## 10. 回滚

`0.14.0-preview.1` 已按用户授权部署到个人 Vercel 预览环境。回滚方式：

```bash
# 回到稳定版
git checkout master

# 丢弃本机预览分支（确认不需要后）
git branch -D preview/winter-atlas

# 若已合并但想回到 v0.13.0
git revert <merge-commit>
# 或
git checkout v0.13.0
python scripts/build_site.py
python scripts/deploy_vercel.py
```

线上回滚：Vercel 项目 → Deployments → 找到 v0.13.0 的生产部署 → Promote to Production；或在 `master` 上重新运行 `python scripts/deploy_vercel.py`。
