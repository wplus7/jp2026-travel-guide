#!/usr/bin/env python3
"""一次性迁移：给每个行程项补稳定 uid，并记录旧 id 映射。

旧 id（d01-01 这类）包含日期和数组下标，重排后会漂移；uid 一旦写入
data/itinerary.json 就不再变化，运行时 patch 一律引用 uid。旧 overlay
里的 d01-01 通过 legacyId 映射到 uid。

用法: python scripts/migrate_stable_ids.py
可重复执行：已有 uid 的项不会改变。
"""
import json
import pathlib
import sys
import uuid

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = pathlib.Path(__file__).resolve().parent.parent
DATA = BASE / "data" / "itinerary.json"
MAP = BASE / "data" / "id_mapping.json"


def main() -> None:
    doc = json.loads(DATA.read_text(encoding="utf-8"))
    mapping = []
    created = 0

    for day in doc.get("days", []):
        for item in day.get("items", []):
            legacy = str(item.get("legacyId") or item.get("id") or "")
            if not item.get("uid"):
                item["uid"] = "act_" + uuid.uuid4().hex
                created += 1
            item["legacyId"] = legacy
            mapping.append({
                "legacyId": legacy,
                "uid": item["uid"],
                "date": day.get("date", ""),
                "title": item.get("title", ""),
            })

    for booking in doc.get("bookings", []):
        booking["booking_id"] = str(booking.get("booking_id") or booking.get("id") or "")

    DATA.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    MAP.write_text(json.dumps({
        "schema": 1,
        "note": "旧 dNN-xx id → 稳定 uid；构建后运行时以 uid 为准。",
        "items": mapping,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"stable ids: {len(mapping)} items, {created} new uid; {len(doc.get('bookings', []))} bookings")


if __name__ == "__main__":
    main()
