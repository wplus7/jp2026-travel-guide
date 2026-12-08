# 项目约定（给 Claude / 未来维护者）

这是王嘉琪 2026 圣诞—2027 元旦日本行程的可迭代项目。任何一次对话后，默认执行：

1. **记录需求**：新需求写入 `docs/需求记录.md`，编号递增（R1、R2…），标注状态。
2. **记录对话**：本轮用户原话（可摘要）与处理结果追加到 `docs/对话记录.md`。
3. **记录决策**：影响结构的取舍写入 `docs/决策记录.md`（为什么这样做）。
4. **改数据而非改页面**：行程内容只改 `data/itinerary.json`，页面由脚本生成。
5. **重新生成**：`python scripts/analyze_route.py && python scripts/build_site.py`
6. **版本管理**：更新 `CHANGELOG.md` 与 `data/itinerary.json` 的 `meta.version`（语义化版本），然后
   `git add -A && git commit -m "feat: ..."`。重要节点打 tag（如 `v0.1.0`）。
7. 页面必须保持：单文件、离线可用、手机优先、无外部依赖。

## 目录

- `data/itinerary.json` 行程主数据（唯一事实来源）
- `data/places.json` 地点经纬度（Nominatim，OSM ODbL）
- `analysis/` 路线分析产物与地理编码日志
- `web/index.html` 生成的手机端页面（可直接发给手机打开）
- `scripts/` 地理编码、路线分析、页面生成脚本
