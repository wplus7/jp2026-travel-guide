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
SYNC_FILE = BASE / "data" / "sync.json"


def load_sync() -> dict:
    """读取可选的同步配置；未配置时页面自动回退为本地账本模式。"""
    if not SYNC_FILE.exists():
        return {}
    try:
        cfg = json.loads(SYNC_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as exc:
        raise SystemExit(f"data/sync.json 格式错误：{exc}") from exc
    url = str(cfg.get("url", "")).strip().rstrip("/")
    key = str(cfg.get("anonKey", "")).strip()
    if not url and not key:
        return {}
    if not url or not key:
        raise SystemExit("data/sync.json 需要同时填写 url 和 anonKey，或两者都留空")
    return {"url": url, "anonKey": key}


def main() -> None:
    data = {key: json.loads(path.read_text(encoding="utf-8")) for key, path in FILES.items()}
    data["generated"] = datetime.date.today().isoformat()
    sync_cfg = load_sync()

    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    sync_payload = json.dumps(sync_cfg, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    template = TEMPLATE.read_text(encoding="utf-8")
    if "__DATA_JSON__" not in template or "__SYNC_JSON__" not in template:
        raise SystemExit("模板缺少 __DATA_JSON__ 或 __SYNC_JSON__ 占位符")
    html = template.replace("__DATA_JSON__", payload).replace("__SYNC_JSON__", sync_payload)
    if "__DATA_JSON__" in html or "__SYNC_JSON__" in html:
        raise SystemExit("占位符替换失败")
    OUT.write_text(html, encoding="utf-8")
    FRIENDLY.write_text(html, encoding="utf-8")  # 方便直接发到手机的中文文件名副本

    kb = OUT.stat().st_size / 1024
    mode = "云端同步已配置" if sync_cfg else "本地账本模式（未配置同步）"
    print(f"已生成 {OUT}（{kb:.0f} KB，数据 {len(data['itinerary']['days'])} 天 / "
          f"{len(data['places'])} 个地点，{mode}）")


if __name__ == "__main__":
    main()
