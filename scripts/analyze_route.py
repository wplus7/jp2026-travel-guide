#!/usr/bin/env python3
"""行程回头路分析。

思路:
1. 每天把路线抽象为有序坐标点，计算「计划顺序」的地面距离。
2. 对中间点做全排列，求「最短顺序」（起终点按实际情况固定），
   两者之差即为可优化的回头路。
3. 跨天检查同一地点是否被重复到访（酒店除外）。
4. 输出 JSON + Markdown 报告。

用法: python scripts/analyze_route.py
"""
import itertools
import json
import math
import pathlib
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = pathlib.Path(__file__).resolve().parent.parent
ITINERARY = BASE / "data" / "itinerary.json"
PLACES = BASE / "data" / "places.json"
OUT_JSON = BASE / "analysis" / "route_analysis.json"
OUT_MD = BASE / "analysis" / "route_analysis.md"

AIRPORTS = {"hkg", "cts", "hnd", "nrt"}
HOTELS = {"otaru_korakuen", "haostay", "hotel_sunroute_shinjuku", "hotel_ginnan"}
HUBS = AIRPORTS | HOTELS
WALK_SPEED = 4.5      # km/h
TRANSIT_SPEED = 22.0  # km/h（含等待）
ROAD_FACTOR = 1.3     # 直线距离 → 实际路程的经验系数

# 坐标算不出来的跨天问题，人工核对后写死，供页面展示
FINDINGS = [
    {"tag": "跨天 · 约 16 km", "title": "12/31 与 1/2 的筑地重复往返",
     "desc": "12/28–12/31 住新宿 Hotel Sunroute Plaza Shinjuku，12/31 往返筑地/银座；1/1 起换住筑地 Hotel Ginnan，1/1–1/2 去迪士尼也更近。"},
    {"tag": "行李", "title": "1/1 换酒店 + 迪士尼乐园",
     "desc": "1/1 从新宿换到筑地 Hotel Ginnan，建议只带随身包去舞滨，大件行李先寄存或寄到 Hotel Ginnan（约 ¥2,000，次日达）。"},
    {"tag": "已优化 · 省 2.8 km", "title": "12/27 河口湖改为顺时针",
     "desc": "大石公园（上午顺光）→ 音乐之森 → 天上山缆车（16:40 日落）→ 酒店，不再东西折返。"},
    {"tag": "已调整", "title": "12/29 改为镰仓一日游 + 六本木观景台",
     "desc": "新宿 → 七里ヶ浜：JR 湘南新宿ライン・横須賀線＋江ノ電（途中换乘1次）；七里ヶ浜→佐助稲荷→报国寺→杉本寺（3 段出租车）→镰仓 → 新宿：JR 横須賀線・湘南新宿ライン → 新宿 → 六本木：地铁，16:00 前到观景台；原新宿御苑年末休园问题不再涉及。"},
    {"tag": "注意", "title": "12/30 上野主要博物馆休馆",
     "desc": "东京国立博物馆 12/26–12/31 休馆（2027/1/1 12:00 起开馆）；12/30 当天以上野公园、阿美横町、秋叶原为主。"},
    {"tag": "必要成本", "title": "12/26 河口湖支线",
     "desc": "羽田→河口湖单程 2.5–3 小时，往返是看富士山的必要成本，不算回头路；建议高速巴士提前订票。"},
    {"tag": "时间风险", "title": "1/3 清晨去成田",
     "desc": "08:15 起飞，04:45 必须从筑地打车出发（约 60–75 分钟）。首班电车赶不上，务必前一晚预约出租车。"},
]


def haversine(a: dict, b: dict) -> float:
    r = 6371.0088
    p1, p2 = math.radians(a["lat"]), math.radians(b["lat"])
    dp = p2 - p1
    dl = math.radians(b["lon"] - a["lon"])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def leg_km(a: dict, b: dict) -> float:
    return haversine(a, b) * ROAD_FACTOR


def path_km(order, pts):
    return sum(leg_km(pts[order[i]], pts[order[i + 1]]) for i in range(len(order) - 1))


def best_order(ids, pts, fixed_start=True, fixed_end=False):
    n = len(ids)
    if n <= 2:
        return list(range(n)), path_km(list(range(n)), pts)
    lo, hi = (1 if fixed_start else 0), (n - 1 if fixed_end else n)
    middle = list(range(lo, hi))
    best, best_len = None, float("inf")
    for perm in itertools.permutations(middle):
        order = list(range(lo)) + list(perm) + list(range(hi, n))
        length = path_km(order, pts)
        if length < best_len:
            best, best_len = order, length
    return best, best_len


def approx_minutes(km: float) -> int:
    speed = WALK_SPEED if km < 2.5 else TRANSIT_SPEED
    return round(km / speed * 60)


def main() -> None:
    itinerary = json.loads(ITINERARY.read_text(encoding="utf-8"))
    places = json.loads(PLACES.read_text(encoding="utf-8"))

    days_out = []
    total_planned = total_optimal = 0.0

    for day in itinerary["days"]:
        ids = day["route"]
        pts = [places[i] for i in ids]
        names = [places[i]["name"] for i in ids]

        ground_legs = []
        has_air = False
        for a, b in zip(ids, ids[1:]):
            if a in AIRPORTS and b in AIRPORTS:
                has_air = True
                continue
            ground_legs.append((a, b, round(leg_km(places[a], places[b]), 1)))

        # 计划顺序的地面距离（跳过航段，不能直接按索引求和）
        planned = sum(km for _, _, km in ground_legs)

        # 闭环：首尾同一地点；否则起点固定
        is_loop = ids[0] == ids[-1]
        # 收尾是酒店/机场时，终点不能重排（当天必须回到住宿或赶飞机）
        fixed_end = is_loop or ids[-1] in HOTELS or ids[-1] in AIRPORTS
        if has_air:
            optimal, optimal_ids = planned, ids
            note = "含航段，顺序由航班决定，不做重排"
        else:
            order, optimal = best_order(ids, pts, fixed_start=True, fixed_end=fixed_end)
            optimal_ids = [ids[i] for i in order]
            note = ""

        saving = planned - optimal
        pct = (saving / planned * 100) if planned else 0
        flagged = saving >= 0.8 and pct >= 8

        total_planned += planned
        total_optimal += optimal

        days_out.append({
            "date": day["date"],
            "title": day["title"],
            "planned_km": round(planned, 1),
            "optimal_km": round(optimal, 1),
            "saving_km": round(saving, 1),
            "saving_pct": round(pct, 1),
            "backtrack": flagged,
            "is_loop": is_loop,
            "has_air": has_air,
            "planned_order": names,
            "optimal_order": [places[i]["name"] for i in optimal_ids],
            "legs": [{"from": places[a]["name"], "to": places[b]["name"], "km": km,
                      "min": approx_minutes(km)} for a, b, km in ground_legs],
            "note": note,
        })

    # 跨天重复到访（排除酒店/机场/枢纽）
    seen = {}
    for day in itinerary["days"]:
        for pid in set(day["route"]):
            if pid in HUBS:
                continue
            seen.setdefault(pid, []).append(day["date"])
    repeats = [
        {"place": places[pid]["name"], "dates": dates, "count": len(dates)}
        for pid, dates in seen.items() if len(dates) > 1
    ]

    result = {
        "total_planned_km": round(total_planned, 1),
        "total_optimal_km": round(total_optimal, 1),
        "total_saving_km": round(total_planned - total_optimal, 1),
        "days": days_out,
        "cross_day_repeats": repeats,
        "findings": FINDINGS,
        "method": "Haversine 直线距离 × 1.3 路程系数；中间点全排列求最短顺序；起终点按实际固定。",
    }
    OUT_JSON.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        "# 路线回头路分析",
        "",
        f"> 方法：{result['method']}",
        f"> 生成时间：{itinerary['meta']['updated']}",
        "",
        "## 总览",
        "",
        f"- 计划地面路程：**{result['total_planned_km']} km**",
        f"- 理论最短路程：**{result['total_optimal_km']} km**",
        f"- 可优化空间：**{result['total_saving_km']} km**",
        "",
        "## 每日对比",
        "",
        "| 日期 | 行程 | 计划 km | 最短 km | 可省 km | 判定 |",
        "|---|---|---:|---:|---:|---|",
    ]
    for d in days_out:
        flag = "⚠️ 有回头路" if d["backtrack"] else ("✓ 顺路" if d["saving_km"] < 0.8 else "接近最优")
        lines.append(f"| {d['date']} | {d['title']} | {d['planned_km']} | {d['optimal_km']} "
                     f"| {d['saving_km']} | {flag} |")

    lines += ["", "## 需要调整的日子", ""]
    flagged_days = [d for d in days_out if d["backtrack"]]
    if not flagged_days:
        lines.append("按坐标计算，每日顺序均接近最短路径。")
    for d in flagged_days:
        lines += [
            f"### {d['date']} {d['title']}",
            "",
            f"- 计划顺序：{' → '.join(d['planned_order'])}",
            f"- 建议顺序：{' → '.join(d['optimal_order'])}",
            f"- 可少走约 **{d['saving_km']} km**（{d['saving_pct']}%）",
            "",
        ]

    lines += ["", "## 跨天重复到访", ""]
    if repeats:
        for r in repeats:
            lines.append(f"- **{r['place']}**：{', '.join(r['dates'])}（{r['count']} 次）")
    else:
        lines.append("无（酒店与机场不计）。")

    lines += [
        "",
        "## 人工结论（坐标算不出来的部分）",
        "",
        "1. **12/31 筑地—银座 与 1/1 换酒店到筑地重复**：12/28–12/31 住新宿 Hotel Sunroute Plaza Shinjuku，"
        "12/31 往返筑地/银座约 16 km；1/1 起换住筑地 Hotel Ginnan，1/1–1/2 去迪士尼也更近。",
        "2. **1/1 换酒店 + 迪士尼乐园**行李建议用宅急便直送 Hotel Ginnan，1/1 只带随身包去舞滨。",
        "3. **12/26 河口湖往返**是富士山支线，单程 2.5–3 小时，属必要成本，不是回头路。",
        "4. **小樽 → 新千岁**经札幌顺路，无回头路。",
        "5. **12/29 已改为镰仓一日游 + 六本木观景台**：新宿 → 七里ヶ浜（JR 湘南新宿ライン・横須賀線＋江ノ電，途中换乘1次）→ 佐助稲荷 → 报国寺 → 杉本寺 → 镰仓 → 新宿：JR 横須賀線・湘南新宿ライン → 新宿 → 六本木：地铁，原新宿御苑年末休园问题不再涉及。",
        "6. **12/30 上野主要博物馆年末休馆**（东博 12/26–12/31），当天以公园、阿美横町为主。",
        "",
    ]
    OUT_MD.write_text("\n".join(lines), encoding="utf-8")

    print(f"计划 {result['total_planned_km']} km / 最短 {result['total_optimal_km']} km / "
          f"可省 {result['total_saving_km']} km")
    for d in days_out:
        mark = "BACKTRACK" if d["backtrack"] else "ok"
        print(f"{d['date']} {mark:9s} {d['planned_km']:6.1f} -> {d['optimal_km']:6.1f} km")
    print(f"已写入 {OUT_JSON} 与 {OUT_MD}")


if __name__ == "__main__":
    main()
