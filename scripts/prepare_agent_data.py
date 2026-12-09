#!/usr/bin/env python3
"""把 V3 行程数据升级为 V3.5 Copilot 底座（可重复运行）。

做的事：
1. 住宿按手账 V2 修正：VIA INN 12/28–12/31，Hotel Ginnan 12/31–1/3。
2. 12/31、1/1、1/2 的日期/酒店/路线同步调整。
3. 12/27 下午两个项目按时间排序。
4. 给每个行程项加稳定 id、flex（fixed/flexible/optional）、locked/optional。
5. 新增 bookings 事实表和 meta.pending 清单。
6. 版本升到 0.4.0。
"""
import json
import pathlib
import shutil

BASE = pathlib.Path(__file__).resolve().parent.parent
SRC = BASE / "data" / "itinerary.json"
BACKUP = BASE / "analysis" / "itinerary-backup-v0.3.0.json"


def find_day(data, date):
    for day in data["days"]:
        if day["date"] == date:
            return day
    raise KeyError(date)


def item(time, title, desc, icon, transit=None):
    row = {"time": time, "title": title, "desc": desc, "icon": icon}
    if transit:
        row["transit"] = transit
    return row


def main():
    data = json.loads(SRC.read_text(encoding="utf-8"))
    if not BACKUP.exists():
        shutil.copy2(SRC, BACKUP)

    # 1. 住宿日期
    for hotel in data["hotels"]:
        if hotel["id"] == "via_inn":
            hotel.update(checkin="2026-12-28", checkout="2026-12-31", nights=3)
        elif hotel["id"] == "hotel_ginnan":
            hotel.update(checkin="2026-12-31", checkout="2027-01-03", nights=3)

    # 2. 12/31 换到筑地
    d31 = find_day(data, "2026-12-31")
    d31["hotel"] = "hotel_ginnan"
    d31["route"] = ["via_inn", "tsukiji", "ginza", "hotel_ginnan"]
    d31["items"] = [
        item("07:30", "新宿退房 → 筑地酒店寄存", "先到 Hotel Ginnan 寄存行李，再逛市场。新宿→筑地约 20–25 分钟。", "train", "地铁"),
        item("08:00", "筑地场外市场", "年末最后一天，市场极其拥挤，8 点前到。玉子烧、海胆、金枪鱼丼。", "food"),
        item("10:30", "银座", "百货 1/1 休息，12/31 多营业至 18:00。银座三越、GINZA SIX。", "shop"),
        item("13:00", "午餐：银座寿司 / 天妇罗", "年末名店需预约；也可去百货餐厅层。", "food"),
        item("15:00", "入住 Hotel Ginnan", "地址：中央区筑地 2-15-4。确认明早 04:45 出租车及凌晨退房方式。", "hotel"),
        item("19:00", "跨年晚餐（务必预约）", "12/31 很多餐厅歇业，提前订好。", "food"),
        item("22:30", "跨年：增上寺 / 明治神宫初诣", "增上寺可看东京塔；明治神宫 0 点后初诣人潮极大，做好排队准备。", "temple"),
    ]
    d31["tips"] = [
        "12/31 从新宿换到筑地，先把行李寄到 Hotel Ginnan，别拖着箱子逛市场",
        "筑地场外市场 12/31 营业但 1/1–1/3 多数店铺休息",
        "跨年夜地铁部分线路通宵运行，但极拥挤；回筑地比回新宿近",
    ]

    # 3. 1/1 从筑地出发去迪士尼乐园
    d11 = find_day(data, "2027-01-01")
    d11["hotel"] = "hotel_ginnan"
    d11["route"] = ["hotel_ginnan", "disneyland", "hotel_ginnan"]
    d11["items"] = [
        item("06:45", "筑地 → 八丁堀 → 舞滨", "日比谷线换 JR 京叶线，预留 45–60 分钟。", "train", "地铁 + JR"),
        item("07:45", "抵达乐园排队", "按官方开园时间安排；1/1 是全年最挤的日子之一。", "ticket"),
        item("08:30", "入园（需指定日期票）", "开园前 30 分钟到。先抢 DPA / 40 周年优先入场。", "ticket"),
        item("全天", "乐园游玩", "建议顺序：美女与野兽 → 飞溅山 → 太空山 → 巡游。午餐错峰 14:00。", "camera"),
        item("20:30", "夜间巡游 / 烟花后离园", "离园高峰在闭园前 30 分钟，可提前或延后 20 分钟走。", "camera"),
    ]
    d11["tips"] = [
        "东京迪士尼已全面实行日期指定票，务必提前在官网购买",
        "1/1–1/3 入园人数全年最高，热门项目排队 120 分钟+",
        "从筑地出发比从新宿少换一次线，但仍建议 06:45 前出门",
    ]

    # 4. 1/2 住筑地，不再换酒店
    d12 = find_day(data, "2027-01-02")
    d12["title"] = "东京迪士尼海洋 · 梦幻泉乡"
    d12["hotel"] = "hotel_ginnan"
    d12["route"] = ["hotel_ginnan", "disneysea", "hotel_ginnan"]
    d12["items"] = [
        item("06:30", "筑地 → 舞滨", "八丁堀换 JR 京叶线，再乘度假区线。", "train", "地铁 + JR"),
        item("07:30", "抵达海洋排队", "按官方开园时间入园。", "ticket"),
        item("开园后", "梦幻泉乡", "优先冰雪奇缘、乐佩公主；查看 DPA 及排队时间。", "ticket"),
        item("下午", "翱翔、地心探险、港湾", "按实际开放与等待时间灵活调整。", "camera"),
        item("19:30", "离园返回筑地", "整理行李，确认凌晨送机。", "train", "JR + 地铁"),
    ]
    d12["tips"] = [
        "今晚住筑地，回酒店比回新宿近；离园后别再安排逛街",
        "迪士尼海洋 1/2 人流极高，开园即入园",
        "今晚务必预约明早 04:45 的出租车去成田",
    ]

    # 5. 12/27 下午按时间排序
    d27 = find_day(data, "2026-12-27")
    d27["items"].sort(key=lambda x: {"08:00": 0, "09:00": 1, "10:30": 2, "12:00": 3, "13:30": 4, "15:30": 5, "17:30": 6, "19:00": 7}.get(x["time"], 99))

    # 6. 稳定 id + 弹性标记
    fixed_words = ("机场", "航班", "起飞", "入住", "退房", "高速巴士", "出租车", "JR 快速", "新干线", "入园", "抵达乐园", "抵达海洋", "抵达新千岁")
    optional_words = ("可选", "自由活动")
    for di, day in enumerate(data["days"], 1):
        for ii, row in enumerate(day.get("items", []), 1):
            row["id"] = f"d{di:02d}-{ii:02d}"
            title = row.get("title", "")
            if any(w in title for w in optional_words):
                row["flex"] = "optional"
                row["optional"] = True
            elif any(w in title for w in fixed_words):
                row["flex"] = "fixed"
                row["locked"] = True
            else:
                row["flex"] = "flexible"

    # 7. bookings 事实表
    data["bookings"] = [
        {"id": "flight-hb2882", "type": "flight", "title": "HB2882 香港 → 新千岁", "date": "2026-12-24", "start": "—", "end": "13:00", "status": "confirmed", "locked": True, "source": "行程单"},
        {"id": "flight-jl502", "type": "flight", "title": "JL502 新千岁 → 羽田", "date": "2026-12-26", "start": "待确认", "end": "待确认", "status": "pending", "locked": True, "source": "行程单未写时间"},
        {"id": "flight-uo857", "type": "flight", "title": "UO857 成田 → 香港", "date": "2027-01-03", "start": "08:15", "end": "—", "status": "confirmed", "locked": True, "source": "行程单"},
        {"id": "hotel-otaru", "type": "hotel", "title": "Otaru Korakuen おたる宏楽園", "date": "2026-12-24", "endDate": "2026-12-26", "status": "confirmed", "locked": True, "source": "酒店确认单"},
        {"id": "hotel-haostay", "type": "hotel", "title": "HAOSTAY 河口湖美術館前", "date": "2026-12-26", "endDate": "2026-12-28", "status": "confirmed", "locked": True, "source": "酒店确认单"},
        {"id": "hotel-via-inn", "type": "hotel", "title": "VIA INN 新宿", "date": "2026-12-28", "endDate": "2026-12-31", "status": "confirmed", "locked": True, "source": "酒店确认单"},
        {"id": "hotel-ginnan", "type": "hotel", "title": "Hotel Ginnan ホテル銀杏", "date": "2026-12-31", "endDate": "2027-01-03", "status": "planned", "locked": True, "source": "待确认改住筑地"},
        {"id": "bus-kawaguchiko", "type": "bus", "title": "河口湖 → 新宿高速巴士", "date": "2026-12-28", "start": "10:00", "end": "12:00", "status": "pending", "locked": True, "source": "待确认预约"},
        {"id": "disney-land", "type": "ticket", "title": "东京迪士尼乐园 1/1", "date": "2027-01-01", "status": "pending", "locked": True, "source": "待确认指定日期票"},
        {"id": "disney-sea", "type": "ticket", "title": "东京迪士尼海洋 1/2", "date": "2027-01-02", "status": "pending", "locked": True, "source": "待确认指定日期票"},
    ]

    # 8. 出发前优先确认
    data.setdefault("meta", {})["pending"] = [
        {"text": "JL502 新千岁→羽田的实际起降时间", "status": "待确认"},
        {"text": "UO857 成田航站楼（T2/T3）", "status": "待确认"},
        {"text": "1/1、1/2 迪士尼指定日期票", "status": "待确认"},
        {"text": "12/28 河口湖→新宿巴士时间与预约", "status": "待确认"},
        {"text": "1/3 04:45 筑地→成田出租车", "status": "待确认"},
    ]
    data["meta"]["version"] = "0.4.0"
    data["meta"]["updated"] = "2026-12-09"

    SRC.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已更新 {SRC}")
    print(f"天数 {len(data['days'])}，行程项 {sum(len(d.get('items', [])) for d in data['days'])}，预订 {len(data['bookings'])}")


if __name__ == "__main__":
    main()
