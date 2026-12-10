#!/usr/bin/env python3
"""把 web/ 部署到 Netlify（Deploy API 直传 zip，不需要安装 Netlify CLI）。

用法：
    python scripts/deploy_netlify.py            # 部署 web/ 到生产环境
    python scripts/deploy_netlify.py --check    # 只检查凭据和站点，不部署
    python scripts/deploy_netlify.py --site netlify-site-id

凭据（都不进仓库）：
    1. NETLIFY_AUTH_TOKEN 环境变量，或文件 %USERPROFILE%\\.netlify-token（一行）
    2. 站点：环境变量 NETLIFY_SITE_ID，或文件 %USERPROFILE%\\.netlify-site（一行），
       也可以不填：脚本会按 netlify.toml 里的站点名或 jp2026 自动匹配唯一站点。

Token 创建：Netlify → User settings → Applications → Personal access tokens。
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'
API = 'https://api.netlify.com/api/v1'
SITE_HINT = 'jp2026'


def read_secret(path: Path) -> str:
    try:
        return path.read_text(encoding='utf-8').strip()
    except OSError:
        return ''


def token() -> str:
    return (os.environ.get('NETLIFY_AUTH_TOKEN') or
            read_secret(Path.home() / '.netlify-token'))


def site_id() -> str:
    return (os.environ.get('NETLIFY_SITE_ID') or
            read_secret(Path.home() / '.netlify-site') or
            read_secret(ROOT / '.netlify-site'))


def request(method: str, path: str, tok: str, data: bytes | None = None,
            ctype: str = 'application/json', timeout: int = 120):
    req = urllib.request.Request(API + path, data=data, method=method)
    req.add_header('Authorization', f'Bearer {tok}')
    if data is not None:
        req.add_header('Content-Type', ctype)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read()
            return resp.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', 'replace')[:500]
        raise SystemExit(f'Netlify API {e.code}: {raw}')
    except urllib.error.URLError as e:
        raise SystemExit(f'连不上 Netlify：{e.reason}')


def resolve_site(tok: str) -> dict:
    sid = site_id()
    if sid:
        status, site = request('GET', f'/sites/{urllib.parse.quote(sid)}', tok, timeout=40)
        if status == 200 and site:
            return site
        raise SystemExit(f'站点 {sid} 查询失败（HTTP {status}），检查 .netlify-site 或权限')
    _, sites = request('GET', '/sites?per_page=100', tok, timeout=40)
    matches = [s for s in (sites or [])
               if SITE_HINT in (s.get('name') or '') or SITE_HINT in (s.get('url') or '')]
    if len(matches) == 1:
        return matches[0]
    if not matches:
        names = ', '.join(sorted(s.get('name', '?') for s in (sites or []))[:20])
        raise SystemExit(f'没找到名字含 {SITE_HINT} 的站点。现有站点：{names or "无"}')
    raise SystemExit('匹配到多个站点，请把站点 ID 写进 %USERPROFILE%\\.netlify-site：\n' +
                     '\n'.join(f'  {s.get("name")}  {s.get("id")}' for s in matches))


def build_zip() -> bytes:
    index = WEB / 'index.html'
    if not index.exists():
        raise SystemExit('web/index.html 不存在，先运行 python scripts/build_site.py')
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in sorted(WEB.rglob('*')):
            if f.is_file():
                z.write(f, f.relative_to(WEB).as_posix())
    return buf.getvalue()


def wait_ready(tok: str, deploy_id: str, timeout: int = 180) -> dict:
    deadline = time.time() + timeout
    deploy = {}
    while time.time() < deadline:
        _, deploy = request('GET', f'/deploys/{deploy_id}', tok, timeout=40)
        state = (deploy or {}).get('state', '')
        print(f'  状态：{state}')
        if state in ('ready', 'current'):
            return deploy
        if state in ('error', 'rejected'):
            raise SystemExit(f'部署失败：{json.dumps(deploy, ensure_ascii=False)[:400]}')
        time.sleep(5)
    raise SystemExit(f'等待部署超时，最后状态：{(deploy or {}).get("state")}')


def verify(url: str, expect: str) -> bool:
    try:
        with urllib.request.urlopen(url + f'?cb={int(time.time())}', timeout=30) as r:
            html = r.read().decode('utf-8', 'replace')
    except Exception as e:  # noqa: BLE001 - 验证失败不该中断报告
        print(f'  线上校验未通过：{e}')
        return False
    ok = expect in html
    print(f'  线上页面 {len(html):,} 字节，{"包含" if ok else "不包含"} {expect}')
    return ok


def main() -> None:
    ap = argparse.ArgumentParser(description='部署 web/ 到 Netlify')
    ap.add_argument('--check', action='store_true', help='只检查凭据与站点')
    ap.add_argument('--site', help='站点 ID（覆盖本地配置）')
    ap.add_argument('--no-wait', action='store_true', help='不等待部署完成')
    args = ap.parse_args()

    if args.site:
        os.environ['NETLIFY_SITE_ID'] = args.site

    tok = token()
    if not tok:
        raise SystemExit(
            '缺少 Netlify token。\n'
            '  1. 打开 https://app.netlify.com/user/applications#personal-access-tokens\n'
            '  2. Create new access token，名字填 jp2026-deploy\n'
            '  3. 新建文件 %USERPROFILE%\\.netlify-token，只粘贴 token 一行（不要放进仓库或聊天）\n'
            '  然后重新运行本脚本。')

    site = resolve_site(tok)
    print(f'站点：{site.get("name")}  {site.get("id")}')
    print(f'地址：{site.get("ssl_url") or site.get("url")}')
    if args.check:
        return

    payload = build_zip()
    print(f'上传 web/：{len(payload):,} 字节（zip）')
    status, deploy = request('POST', f'/sites/{site["id"]}/deploys', tok,
                             data=payload, ctype='application/zip')
    if status not in (200, 201) or not deploy:
        raise SystemExit(f'创建部署失败：HTTP {status}')
    deploy_id = deploy.get('id')
    print(f'部署 ID：{deploy_id}')
    if args.no_wait:
        return

    deploy = wait_ready(tok, deploy_id)
    url = deploy.get('ssl_url') or deploy.get('url') or site.get('ssl_url') or site.get('url')
    print(f'已上线：{url}')
    version = json.loads((ROOT / 'data' / 'itinerary.json').read_text(encoding='utf-8'))['meta']['version']
    if url and not verify(url, f'"{version}"'):
        print(f'  提示：线上页面没找到版本号 {version}，请浏览器强刷或检查是否部署到了正确站点。')


if __name__ == '__main__':
    main()
