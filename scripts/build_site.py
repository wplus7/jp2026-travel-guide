#!/usr/bin/env python3
"""把 data/ 下的 JSON 注入模板，生成单文件手机页面 web/index.html。

用法: python scripts/build_site.py
"""
import datetime
import hashlib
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
PREFERENCES_FILE = BASE / "PREFERENCES.md"

# AI 行程管家总开关：暂时关闭时，页面隐藏全部入口并禁止请求 /functions/v1/agent。
# 保留现有代码与数据，需要恢复时改为 True 后重新运行本脚本即可。
AI_ENABLED = False


def assert_public_key(key: str) -> None:
    """拒绝把 service_role / sb_secret_ 管理密钥打进前端 HTML。"""
    if key.startswith("sb_secret_"):
        raise SystemExit("data/sync.json 的 anonKey 看起来是 Supabase 管理密钥（sb_secret_），不能放进网页")
    if key.count(".") == 2:
        import base64
        try:
            payload = key.split(".")[1]
            payload += "=" * (-len(payload) % 4)
            data = json.loads(base64.urlsafe_b64decode(payload.encode("ascii")).decode("utf-8"))
        except Exception:
            return
        if isinstance(data, dict) and data.get("role") == "service_role":
            raise SystemExit("data/sync.json 的 anonKey 是 service_role JWT，绝不能放进网页")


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
    assert_public_key(key)
    out = {"url": url, "anonKey": key}
    # 可选能力开关：revisions 需先运行 v0.5 增量 migration；agent 需先部署
    # Edge Function 并配置 DEEPSEEK_API_KEY。配置缺失时客户端自动回退。
    for flag in ("revisions", "agent"):
        if cfg.get(flag) is True and (AI_ENABLED or flag != "agent"):
            out[flag] = True
    if AI_ENABLED and cfg.get("agentUrl"):
        out["agentUrl"] = str(cfg["agentUrl"]).strip()
    return out


def main() -> None:
    data = {key: json.loads(path.read_text(encoding="utf-8")) for key, path in FILES.items()}
    data["generated"] = datetime.date.today().isoformat()

    # 基线指纹：patch v2 会记录 base_version；重新部署导致基线变化时，
    # 客户端能发现旧调整引用的活动/订单已不存在，而不是静默错位。
    itinerary = data["itinerary"]
    base_blob = json.dumps(
        {"days": itinerary.get("days", []), "bookings": itinerary.get("bookings", []),
         "hotels": itinerary.get("hotels", [])},
        ensure_ascii=False, sort_keys=True, separators=(",", ":"),
    )
    base_hash = hashlib.sha256(base_blob.encode("utf-8")).hexdigest()[:12]
    version = str(itinerary.get("meta", {}).get("version", "0"))
    itinerary.setdefault("meta", {})["base_hash"] = base_hash
    itinerary["meta"]["base_version"] = f"{version}+{base_hash}"

    sync_cfg = load_sync()

    # 仓库里的 PREFERENCES.md 作为种子偏好注入页面；用户可在「记忆」里
    # 一键载入，再按自己的实际情况修改。它不包含密钥或支付资料。
    try:
        preferences_md = PREFERENCES_FILE.read_text(encoding="utf-8")
    except OSError:
        preferences_md = ""
    preferences_payload = json.dumps(
        preferences_md, ensure_ascii=False
    ).replace("</", "<\\/")

    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    sync_payload = json.dumps(sync_cfg, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    template = TEMPLATE.read_text(encoding="utf-8")
    placeholders = ("__DATA_JSON__", "__SYNC_JSON__", "__PREFERENCES_MD__", "__VERSION__", "__AI_ENABLED__")
    for name in placeholders:
        if name not in template:
            raise SystemExit(f"模板缺少 {name} 占位符")
    version_text = (version.replace("&", "&amp;").replace("<", "&lt;")
                    .replace(">", "&gt;").replace('"', "&quot;"))
    html = (template.replace("__PREFERENCES_MD__", preferences_payload)
            .replace("__DATA_JSON__", payload)
            .replace("__SYNC_JSON__", sync_payload)
            .replace("__VERSION__", version_text)
            .replace("__AI_ENABLED__", "true" if AI_ENABLED else "false"))
    for name in placeholders:
        if name in html:
            raise SystemExit(f"{name} 占位符替换失败")
    OUT.write_text(html, encoding="utf-8")
    FRIENDLY.write_text(html, encoding="utf-8")  # 方便直接发到手机的中文文件名副本
    # 页面每次打开都会 no-store 拉取这个小文件；发现线上版本更新时提示刷新，
    # 避免手机一直停在旧页面（旧页面没有账本上下文 / 记账确认卡）。
    version_info = {
        "version": version,
        "built": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
    }
    (OUT.parent / "version.json").write_text(
        json.dumps(version_info, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    kb = OUT.stat().st_size / 1024
    mode = "云端同步已配置" if sync_cfg else "本地账本模式（未配置同步）"
    print(f"已生成 {OUT}（{kb:.0f} KB，数据 {len(data['itinerary']['days'])} 天 / "
          f"{len(data['places'])} 个地点，{mode}）")


if __name__ == "__main__":
    main()
