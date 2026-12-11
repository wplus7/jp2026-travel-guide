#!/usr/bin/env python3
"""把 web/ 直接传到 Vercel 生产环境（不走构建，不消耗 Netlify 构建额度）。

用法：
    python scripts/deploy_vercel.py --check   # 校验 token、看项目是否已存在
    python scripts/deploy_vercel.py           # 部署到生产并等待 READY、核对版本号
    python scripts/deploy_vercel.py --project 另一个名字

凭据（都不进仓库）：
    NETLIFY 之外的新家：token 放环境变量 VERCEL_TOKEN，或一行文件 %USERPROFILE%\\.vercel-token。
    项目名放环境变量 VERCEL_PROJECT，或 %USERPROFILE%\\.vercel-project（不填用默认）。

Token 创建：https://vercel.com/account/tokens → Create（Scope 选个人账号）。
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'
API = 'https://api.vercel.com'
DEFAULT_PROJECT = 'jp2026-wjq-7f3a'
SKIP_FILES = {'_headers'}  # Netlify 专用，Vercel 用 vercel.json


def read_secret(path: Path) -> str:
    try:
        return path.read_text(encoding='utf-8').strip()
    except OSError:
        return ''


def token() -> str:
    return (os.environ.get('VERCEL_TOKEN') or
            read_secret(Path.home() / '.vercel-token') or
            read_secret(Path.home() / '.vercel-token.txt'))


def project_name() -> str:
    return (os.environ.get('VERCEL_PROJECT') or
            read_secret(Path.home() / '.vercel-project') or
            DEFAULT_PROJECT)


def team_id() -> str:
    return (os.environ.get('VERCEL_TEAM_ID') or
            read_secret(Path.home() / '.vercel-team'))


def with_team(path: str, team: str) -> str:
    if not team or 'teamId=' in path:
        return path
    return path + ('&' if '?' in path else '?') + 'teamId=' + urllib.parse.quote(team)


def request(method: str, path: str, tok: str, payload: dict | None = None,
            timeout: int = 120, team: str | None = None):
    data = json.dumps(payload).encode('utf-8') if payload is not None else None
    if team is None:
        team = team_id()
    req = urllib.request.Request(API + with_team(path, team), data=data, method=method)
    req.add_header('Authorization', f'Bearer {tok}')
    if data is not None:
        req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read()
            return resp.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', 'replace')[:600]
        try:
            err = json.loads(raw)
            msg = err.get('error', {}).get('message') or raw
            code = err.get('error', {}).get('code') or e.code
        except json.JSONDecodeError:
            msg, code = raw, e.code
        raise SystemExit(f'Vercel API 失败（{code}）：{msg}')
    except urllib.error.URLError as e:
        raise SystemExit(f'连不上 Vercel：{e.reason}')


def collect_files() -> list[dict]:
    index = WEB / 'index.html'
    if not index.exists():
        raise SystemExit('web/index.html 不存在，先运行 python scripts/build_site.py')
    files = []
    for f in sorted(WEB.rglob('*')):
        if not f.is_file() or f.name in SKIP_FILES:
            continue
        raw = f.read_bytes()
        files.append({
            'file': f.relative_to(WEB).as_posix(),
            'data': base64.b64encode(raw).decode('ascii'),
            'encoding': 'base64',
        })
    return files


def wait_ready(tok: str, deploy_id: str, timeout: int = 240) -> dict:
    deadline = time.time() + timeout
    deploy = {}
    while time.time() < deadline:
        _, deploy = request('GET', f'/v13/deployments/{deploy_id}', tok, timeout=40)
        state = (deploy or {}).get('readyState') or (deploy or {}).get('status') or ''
        print(f'  状态：{state}')
        if state == 'READY':
            return deploy
        if state in ('ERROR', 'CANCELED'):
            raise SystemExit('部署失败：' + json.dumps(deploy, ensure_ascii=False)[:500])
        time.sleep(5)
    raise SystemExit(f'等待部署超时，最后状态：{(deploy or {}).get("readyState")}')


def verify(url: str, expect: str) -> bool:
    try:
        with urllib.request.urlopen(url + f'?cb={int(time.time())}', timeout=30) as r:
            html = r.read().decode('utf-8', 'replace')
            headers = r.headers
    except Exception as e:  # noqa: BLE001 - 验证失败只报告，不中断
        print(f'  线上校验未通过：{e}')
        return False
    ok = expect in html
    print(f'  线上 {len(html):,} 字节，{"包含" if ok else "不包含"}版本号 {expect}'
          f'；X-Robots-Tag={headers.get("X-Robots-Tag", "缺失")}')
    return ok


def main() -> None:
    ap = argparse.ArgumentParser(description='部署 web/ 到 Vercel 生产环境')
    ap.add_argument('--check', action='store_true', help='只校验 token 和项目')
    ap.add_argument('--project', help='Vercel 项目名（默认 jp2026-wjq-7f3a）')
    ap.add_argument('--no-wait', action='store_true', help='不等待部署完成')
    args = ap.parse_args()

    tok = token()
    if not tok:
        raise SystemExit(
            '缺少 Vercel token。\n'
            '  1. 打开 https://vercel.com/account/tokens ，Create，名字填 jp2026-deploy\n'
            '  2. 复制 token，新建文件 %USERPROFILE%\\.vercel-token，只粘这一行\n'
            '  3. 不要贴到聊天、不要放进项目文件夹\n'
            '  然后重新运行。')

    name = args.project or project_name()
    team = team_id()
    if team:
        # Team-scoped tokens return 404 from /v2/user; the team id is enough.
        print(f'账号：Team 范围 token（{team}）')
    else:
        _, user = request('GET', '/v2/user', tok, timeout=40, team='')
        who = (user or {}).get('user', {})
        print(f'账号：{who.get("username") or who.get("email") or "?"}')

    _, projects = request('GET', '/v9/projects?limit=100', tok, timeout=40)
    proj = next((p for p in (projects or {}).get('projects', [])
                 if p.get('name') == name), None)
    if proj:
        print(f'项目：{proj.get("name")}（已存在）')
        aliases = [a.get('alias') for a in proj.get('alias', []) if a.get('alias')]
        if aliases:
            print(f'现有域名：{", ".join(aliases)}')
    else:
        print(f'项目：{name}（首次部署时自动创建）')
    if args.check:
        return

    files = collect_files()
    total = sum(len(f['data']) for f in files)
    print(f'上传 web/：{len(files)} 个文件，base64 {total:,} 字符')

    _, deploy = request('POST', '/v13/deployments?forceNew=1', tok, payload={
        'name': name,
        'files': files,
        'target': 'production',
        'projectSettings': {
            'framework': None,
            'buildCommand': None,
            'outputDirectory': None,
            'installCommand': None,
        },
    })
    deploy_id = (deploy or {}).get('id')
    if not deploy_id:
        raise SystemExit('创建部署失败：返回里没有 id')
    print(f'部署 ID：{deploy_id}')

    if args.no_wait:
        return
    deploy = wait_ready(tok, deploy_id)
    # Vercel 偶尔把 production 部署停在 STAGED，不会自动指向正式域名；需要显式 promote。
    if (deploy or {}).get('readySubstate') == 'STAGED' and proj and proj.get('id'):
        request('POST', f'/v9/projects/{proj.get("id")}/promote/{deploy_id}', tok,
                payload={}, timeout=60)
        print('  状态：已提升为生产版本')
        _, deploy = request('GET', f'/v13/deployments/{deploy_id}', tok, timeout=40)
    # 部署专属 URL 受 Deployment Protection 保护（302 到登录页），对外的生产域名才是正式域名
    aliases = [a if isinstance(a, str) else a.get('alias')
               for a in deploy.get('alias', []) or []]
    aliases = [a for a in aliases if a]
    # 正式域名优先；部署专属别名可能启用 Deployment Protection，不适合做验收地址。
    url = f'{name}.vercel.app' if proj else (aliases[0] if aliases else f'{name}.vercel.app')
    if not url.startswith('http'):
        url = 'https://' + url
    print(f'已上线：{url}')
    version = json.loads((ROOT / 'data' / 'itinerary.json').read_text(encoding='utf-8'))['meta']['version']
    if url and not verify(url, f'"{version}"'):
        print(f'  提示：没在页面里找到版本号 {version}，请强刷或检查项目域名。')


if __name__ == '__main__':
    main()
