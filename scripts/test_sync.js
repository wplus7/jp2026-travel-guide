// 开发用：双浏览器 profile + 本地 mock Supabase RPC，联调房间同步。
// 依赖：本机 Chrome；先运行 `python -m http.server 8765 -d web`。
// 用法: node scripts/test_sync.js
//
// 不连接真实 Supabase，也不写任何真实 key；mock 只在 127.0.0.1:8788 内存里跑。
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SITE = 'http://127.0.0.1:8765/_sync-test.html#money';
const MOCK_PORT = 8788;
const SYNC_HTML = path.join(__dirname, '..', 'web', '_sync-test.html');
const wait = ms => new Promise(r => setTimeout(r, ms));

const results = [];
function ok(name, cond, detail) {
  results.push({name, cond: !!cond, detail});
  console.log(`${cond ? '  ok  ' : '  FAIL'} ${name}${!cond && detail ? ' — ' + detail : ''}`);
}

/* ---------------- mock Supabase (RPC only) ---------------- */
const rooms = new Map();
let seq = 0;
let roomSeq = 0;

function lwwWins(a, b) {
  return b.updated_at > a.updated_at || (b.updated_at === a.updated_at && b.updated_by > a.updated_by);
}
function applyRecords(room, records) {
  const ids = [];
  for (const rec of records || []) {
    if (!rec || typeof rec !== 'object') throw new Error('BAD_RECORD');
    if (!rec.rec_id || !['expense', 'settings', 'memory', 'itinerary_patch'].includes(rec.kind)) throw new Error('BAD_RECORD');
    const row = {
      rec_id: String(rec.rec_id), kind: rec.kind,
      payload: rec.payload && typeof rec.payload === 'object' ? rec.payload : {},
      deleted: !!rec.deleted,
      updated_at: Number(rec.updated_at) || 0,
      updated_by: ['m1', 'm2'].includes(rec.updated_by) ? rec.updated_by : 'm1'
    };
    ids.push(row.rec_id);
    const old = room.records.get(row.rec_id);
    if (!old || lwwWins(old, row)) {
      row.server_seq = ++seq;
      room.records.set(row.rec_id, row);
    }
  }
  return ids;
}
function roomJson(room) {
  return {
    room_id: room.id,
    records: [...room.records.values()].sort((a, b) => a.server_seq - b.server_seq),
    cursor: Math.max(0, ...[...room.records.values()].map(r => r.server_seq)),
    server_now: Date.now()
  };
}

const mock = http.createServer((req, res) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, accept, apikey',
    'Access-Control-Max-Age': '600'
  };
  if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return; }
  if (req.method !== 'POST') { res.writeHead(405, headers); res.end('{}'); return; }

  let raw = '';
  req.on('data', c => { raw += c; });
  req.on('end', () => {
    const send = (status, obj) => { res.writeHead(status, headers); res.end(JSON.stringify(obj)); };
    try {
      const body = raw ? JSON.parse(raw) : {};
      const name = (req.url || '').split('/').pop();
      if (name === 'trip_create') {
        const code = String(body.p_code || '').toUpperCase().replace(/-/g, '');
        if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$/.test(code)) return send(400, {message: 'BAD_CODE'});
        if (rooms.has(code)) return send(409, {message: 'CODE_TAKEN'});
        const room = {id: 'room-' + (++roomSeq), code, records: new Map()};
        rooms.set(code, room);
        applyRecords(room, body.p_records);
        return send(200, roomJson(room));
      }
      if (name === 'trip_sync') {
        const code = String(body.p_code || '').toUpperCase().replace(/-/g, '');
        if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$/.test(code)) return send(400, {message: 'BAD_CODE'});
        const room = rooms.get(code);
        if (!room) return send(400, {message: 'ROOM_NOT_FOUND'});
        applyRecords(room, body.p_records);
        const since = Number(body.p_since) || 0;
        const pushed = new Set((body.p_records || []).map(r => String(r.rec_id)));
        const rows = [...room.records.values()]
          .filter(r => r.server_seq > since || pushed.has(r.rec_id))
          .sort((a, b) => a.server_seq - b.server_seq);
        return send(200, {
          room_id: room.id, records: rows, cursor: roomJson(room).cursor, server_now: Date.now()
        });
      }
      return send(404, {message: 'NOT_FOUND'});
    } catch (e) {
      return send(400, {message: String(e.message || e)});
    }
  });
});

/* ---------------- CDP browser ---------------- */
async function launch(port, profile) {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${path.join(__dirname, '..', 'analysis', 'cdp-profile', profile)}`,
    'about:blank'
  ], {stdio: 'ignore'});

  let wsUrl = null;
  for (let i = 0; i < 50; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      wsUrl = tabs.find(t => t.type === 'page')?.webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch {}
    await wait(300);
  }
  if (!wsUrl) { chrome.kill(); throw new Error('CDP not ready on ' + port); }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.text || 'exception');
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200));
    }
  };
  const send = (method, params = {}) => new Promise(res => {
    const i = ++id; pending.set(i, res); ws.send(JSON.stringify({id: i, method, params}));
  });
  const ev = async expression => {
    const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (r.result?.exceptionDetails) return {__error: r.result.exceptionDetails.text};
    return r.result?.result?.value;
  };
  const json = async expression => {
    const v = await ev(expression);
    try { return JSON.parse(v); } catch { return v; }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');

  return {
    chrome, send, ev, json, errors,
    async open() {
      await send('Page.navigate', {url: SITE});
      for (let i = 0; i < 40; i++) {
        await wait(250);
        if (await ev(`document.readyState === 'complete' && !!document.querySelector('#moneyTotal')`)) break;
      }
      await wait(400);
    },
    async clearStorage() {
      await ev(`try{Object.keys(localStorage).filter(k=>k.startsWith('jp2026.')).forEach(k=>localStorage.removeItem(k))}catch(e){}`);
      await send('Page.reload');
      await wait(1200);
    },
    close() { try { ws.close(); } catch {} chrome.kill(); }
  };
}

/* ---------------- page helpers ---------------- */
async function openSettings(p) {
  const r = await p.ev(`(()=>{const b=document.querySelector('[data-settings]');if(!b)return 'no-button';b.click();return 'ok'})()`);
  await wait(450);
  return r;
}
async function syncButton(p) {
  await openSettings(p);
  const r = await p.ev(`(()=>{const b=document.querySelector('[data-sync-now]');if(!b)return 'no-sync-button';b.click();return 'ok'})()`);
  await wait(700);
  return r;
}
async function addExpense(p, title, amount) {
  await p.ev(`location.hash='#money/list'`);
  await wait(350);
  const opened = await p.ev(`(()=>{const b=document.querySelector('#addExpense');if(!b)return 0;b.click();return 1})()`);
  await wait(400);
  if (!opened) return false;
  await p.ev(`(()=>{
    document.querySelector('#exAmount').value=${JSON.stringify(String(amount))};
    document.querySelector('#exTitle').value=${JSON.stringify(title)};
    document.querySelector('#exDate').value='2026-12-25';
    document.querySelector('#expenseForm').requestSubmit();
    return 1;
  })()`);
  await wait(800);
  return true;
}
async function moneyState(p) {
  return p.json(`JSON.stringify((()=>{
    const m=JSON.parse(localStorage.getItem('jp2026.money.v1')||'{}');
    return {roomCode:m.roomCode||'', expenses:(m.expenses||[]).map(e=>({id:e.id,title:e.title,deleted:!!e.deleted}))};
  })())`);
}
async function waitFor(fn, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return true;
    await wait(300);
  }
  return false;
}

/* ---------------- run ---------------- */
(async () => {
  // 注入 mock 配置的临时页面（测试后删除）
  const built = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  const syncLine = built.match(/const SYNC = \{[^\n]*\};/);
  if (!syncLine) throw new Error('built HTML missing const SYNC line');
  fs.writeFileSync(SYNC_HTML, built.replace(
    syncLine[0],
    'const SYNC = {"url":"http://127.0.0.1:8788","anonKey":"test-anon-key"};'
  ));

  await new Promise(res => mock.listen(MOCK_PORT, '127.0.0.1', res));
  const A = await launch(9231, 'sync-a');
  const B = await launch(9232, 'sync-b');

  try {
    console.log('准备');
    await A.open(); await A.clearStorage(); await A.open();
    await B.open(); await B.clearStorage(); await B.open();

    console.log('创建与加入房间');
    ok('A 打开设置', await openSettings(A) === 'ok');
    await A.ev(`document.querySelector('[data-sync-create]').click()`);
    await wait(450);
    await A.ev(`document.querySelector('#crGo').click()`);
    const created = await waitFor(async () => (await moneyState(A)).roomCode.length === 12);
    const a0 = await moneyState(A);
    ok('A 创建 12 位房间', created && a0.roomCode.length === 12, JSON.stringify(a0));

    await openSettings(B);
    await B.ev(`document.querySelector('[data-sync-join]').click()`);
    await wait(450);
    await B.ev(`(()=>{
      const b=document.querySelector('#joinIdentity [data-value="m2"]'); if(b) b.click();
      document.querySelector('#joinCode').value=${JSON.stringify(a0.roomCode)};
      document.querySelector('#joinGo').click();
      return 1;
    })()`);
    const joined = await waitFor(async () => (await moneyState(B)).roomCode === a0.roomCode);
    const bMember = await B.json(`localStorage.getItem('jp2026.member.v1')`);
    ok('B 加入同一房间且身份为 m2', joined && bMember?.id === 'm2', `member=${JSON.stringify(bMember)} ` + JSON.stringify(await moneyState(B)));
    ok('B 同步到 A 的设置记录', await B.ev(`!!JSON.parse(localStorage.getItem('jp2026.money.v1')).roomId`));

    console.log('A → B');
    await addExpense(A, '小樽咖啡', 1800);
    await wait(800);
    const aPushed = await waitFor(async () => (await moneyState(A)).expenses.some(e => e.title === '小樽咖啡' && !e.deleted));
    ok('A 本地写入账目', aPushed);
    await syncButton(B);
    const bGot = await waitFor(async () => (await moneyState(B)).expenses.some(e => e.title === '小樽咖啡'));
    const b1 = await moneyState(B);
    ok('B 拉取到 A 的账目', bGot && b1.expenses.find(e => e.title === '小樽咖啡').deleted === false, JSON.stringify(b1));

    console.log('B → A');
    await addExpense(B, '河口湖巴士', 2200);
    await wait(800);
    await syncButton(A);
    const aGot = await waitFor(async () => (await moneyState(A)).expenses.some(e => e.title === '河口湖巴士'));
    ok('A 拉取到 B 的账目', aGot, JSON.stringify(await moneyState(A)));

    console.log('删除墓碑');
    await A.ev(`location.hash='#money/list'`);
    await wait(350);
    const deletedLocally = await A.ev(`(()=>{
      const rows=[...document.querySelectorAll('#moneyListRows .money-row')];
      const i=rows.findIndex(r=>r.textContent.includes('小樽咖啡'));
      if(i<0) return 0;
      document.querySelectorAll('#moneyListRows [data-del]')[i].click(); return 1;
    })()`);
    await wait(900);
    const aTomb = await moneyState(A);
    ok('A 本地写入删除墓碑', deletedLocally === 1 && aTomb.expenses.find(e => e.title === '小樽咖啡')?.deleted === true, JSON.stringify(aTomb));
    await syncButton(A);
    await syncButton(B);
    const tomb = await waitFor(async () => {
      const s = await moneyState(B);
      const e = s.expenses.find(x => x.title === '小樽咖啡');
      return e && e.deleted === true;
    });
    ok('删除墓碑同步到 B', tomb, JSON.stringify(await moneyState(B)));

    console.log('离线队列');
    await B.send('Network.emulateNetworkConditions', {offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
    await wait(350);
    const offline = await B.ev(`navigator.onLine`);
    await addExpense(B, '离线饭团', 500);
    const queued = await waitFor(async () => Number(await B.ev(`JSON.parse(localStorage.getItem('jp2026.money.queue.v1')||'[]').length`)) > 0, 3000);
    ok('离线时写入本地并进入待同步队列', offline === false && queued, `online=${offline} queued=${queued}`);
    await B.send('Network.emulateNetworkConditions', {offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
    await wait(500);
    await syncButton(B);
    await syncButton(A);
    const merged = await waitFor(async () => (await moneyState(A)).expenses.some(e => e.title === '离线饭团'));
    const emptyQueue = await B.ev(`JSON.parse(localStorage.getItem('jp2026.money.queue.v1')||'[]').length`);
    ok('恢复网络后离线账目合并到 A', merged && emptyQueue === 0, `merged=${merged} queue=${emptyQueue}`);

    console.log('记忆与行程调整同步');
    await A.ev(`addMemory('两人都不吃生鱼')`);
    await wait(600);
    await syncButton(B);
    const memB = await waitFor(async () => await B.ev(`MEMORIES.some(m=>m.text==='两人都不吃生鱼')`));
    ok('B 拉取到 A 的记忆', memB);

    await A.ev(`commitCopilotPatch({title:'同步测试',summary:'',ops:[{op:'insert',date:'2026-12-24',after:'d01-02',item:{time:'16:00',title:'同步测试休息',desc:'',icon:'hotel'}}]},'ai')`);
    await wait(700);
    await syncButton(B);
    const patchB = await waitFor(async () => await B.ev(`DAYS.some(d=>d.items.some(i=>i.title==='同步测试休息'))`));
    ok('B 拉取到 A 的行程调整并重算行程', patchB);

    console.log('错误处理');
    const bad = await B.ev(`(async()=>{try{
      const r=await fetch('http://127.0.0.1:8788/rest/v1/rpc/trip_sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_code:'ZZZZZZZZZZZZ',p_since:0,p_records:[]})});
      return r.status;
    }catch(e){return String(e)}})()`);
    ok('不存在的房间码返回 400', bad === 400, String(bad));

    const errors = [...A.errors, ...B.errors];
    if (errors.length) console.log('\n页面错误：\n - ' + [...new Set(errors)].join('\n - '));
    const failed = results.filter(r => !r.cond);
    console.log(`\n${results.length - failed.length}/${results.length} 项通过${failed.length ? '，有失败' : ''}`);
    if (failed.length || errors.length) process.exitCode = 1;
  } finally {
    A.close(); B.close();
    mock.close();
    try { fs.unlinkSync(SYNC_HTML); } catch {}
  }
})().catch(e => { console.error(e); process.exit(1); });
