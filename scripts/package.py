#!/usr/bin/env python3
"""打包交付文件：完整源码 zip + 可直接拖到 Netlify Drop 的 website zip。

用法: python scripts/package.py
输出: ../交付/JP2026-旅行攻略-源码.zip
      ../交付/JP2026-旅行攻略-website.zip
"""
import pathlib
import sys
import zipfile

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BASE = pathlib.Path(__file__).resolve().parent.parent
OUT = BASE.parent / "交付"
SRC_ZIP = OUT / "JP2026-旅行攻略-源码.zip"
WEB_ZIP = OUT / "JP2026-旅行攻略-website.zip"

EXCLUDE_DIRS = {".git", "__pycache__", ".netlify", "cdp-profile", "shots"}
EXCLUDE_FILES = {"_check.js", "_vw.html"}


def skip(rel: pathlib.PurePath) -> bool:
    if any(part in EXCLUDE_DIRS for part in rel.parts):
        return True
    return rel.name in EXCLUDE_FILES or rel.suffix.lower() in {".pyc", ".png", ".jpg", ".jpeg"}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(SRC_ZIP, "w", zipfile.ZIP_DEFLATED) as z:
        for path in sorted(BASE.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(BASE)
            if skip(rel):
                continue
            z.write(path, pathlib.PurePosixPath("JP2026-旅行攻略") / rel)

    with zipfile.ZipFile(WEB_ZIP, "w", zipfile.ZIP_DEFLATED) as z:
        for name in ("index.html", "robots.txt", "_headers"):
            path = BASE / "web" / name
            if path.exists():
                z.write(path, name)

    for path in (SRC_ZIP, WEB_ZIP):
        print(f"{path}  {path.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
