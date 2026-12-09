#!/usr/bin/env python3
"""把 data/ 下的 JSON 注入模板，生成单文件手机页面 web/index.html。

用法: python scripts/build_site.py
"""
import datetime
import json
import pathlib
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE = BASE / "templates" / "template.html"
OUT = BASE / "web" / "index.html"
FRIENDLY = BASE / "日本行程-2026.html"

FILES = {
    "itinerary": BASE / "data" / "itinerary.json",
    "places": BASE / "data" / "places.json",
    "analysis": BASE / "analysis" / "route_analysis.json",
    "guide": BASE / "data" / "guide.json",
}


def main() -> None:
    data = {key: json.loads(path.read_text(encoding="utf-8")) for key, path in FILES.items()}
    data["generated"] = datetime.date.today().isoformat()

    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = TEMPLATE.read_text(encoding="utf-8").replace("__DATA_JSON__", payload)
    OUT.write_text(html, encoding="utf-8")
    FRIENDLY.write_text(html, encoding="utf-8")  # 方便直接发到手机的中文文件名副本

    kb = OUT.stat().st_size / 1024
    print(f"已生成 {OUT}（{kb:.0f} KB，数据 {len(data['itinerary']['days'])} 天 / "
          f"{len(data['places'])} 个地点）")


if __name__ == "__main__":
    main()
