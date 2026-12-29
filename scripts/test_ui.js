// 开发用：CDP 交互回归测试（hash、记账、XSS、删除撤销、离线文件）。
// 依赖：本机 Chrome；先运行 `python -m http.server 8765 -d web`。
// 用法: node scripts/test_ui.js
const { spawn } = require('child_process');
const path = require('path');
const { pathToFileURL } = require('url');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:8765/index.html';
const PORT = 9225;
const wait = ms => new Promise(r => setTimeout(r, ms));

const results = [];
function ok(name, cond, detail) {
  results.push({name, cond: !!cond, detail});
  console.log(`${cond ? '  ok  ' : '  FAIL'} ${name}${!cond && detail ? ' — ' + detail : ''}`);
}

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${path.join(__dirname, '..', 'analysis', 'cdp-profile', 'ui-test')}`,
    'about:blank'
  ], {stdio: 'ignore'});

  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      wsUrl = tabs[0]?.webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch {}
    await wait(300);
  }
  if (!wsUrl) { chrome.kill(); throw new Error('CDP not ready'); }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const problems = [];
  let current = '';
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      problems.push(`[${current}] exception: ${m.params.exceptionDetails?.text || 'unknown'}`);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      problems.push(`[${current}] console.error: ` + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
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
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    screenOrientation: {type: 'portraitPrimary', angle: 0}
  });

  current = 'init';
  await send('Page.navigate', {url: BASE + '#days'});
  await wait(900);
  await ev(`try{['jp2026.money.v1','jp2026.money.seeds.v1','jp2026.money.queue.v1','jp2026.money.cursor.v1','jp2026.money.meta.v1','jp2026.member.v1'].forEach(k=>localStorage.removeItem(k))}catch(e){}`);
  await send('Page.reload');
  await wait(900);

  // 1. hash 路由
  console.log('hash 路由');
  const tabs = [
    ['#days', 'days', ''],
    ['#map', 'route', 'map'],
    ['#analysis', 'route', 'analysis'],
    ['#route', 'route', 'analysis'],
    ['#money', 'money', 'overview'],
    ['#money/list', 'money', 'list'],
    ['#money/settle', 'money', 'settle'],
    ['#tips', 'tips', ''],
    ['#check', 'check', '']
  ];
  for (const [hash, tab, view] of tabs) {
    current = hash;
    await ev(`location.hash = ${JSON.stringify(hash)}`);
    await wait(360);
    const s = await json(`JSON.stringify({tab:document.body.dataset.tab,panel:(document.querySelector('.panel.active')||{}).id||'',routeMap:document.querySelector('#route-map').hidden?0:1,routeAna:document.querySelector('#route-analysis').hidden?0:1,moneyView:document.body.dataset.moneyView||''})`);
    let viewOk = true;
    if (tab === 'route') viewOk = s && (view === 'map' ? s.routeMap === 1 && s.routeAna === 0 : s.routeMap === 0 && s.routeAna === 1);
    else if (tab === 'money') viewOk = s && s.moneyView === view;
    ok(`打开 ${hash}`, s && s.tab === tab && s.panel === 'tab-' + tab && viewOk, JSON.stringify(s));
  }

  // 2. 记一笔（含 XSS 文本）
  console.log('记账与持久化');
  current = 'add';
  await ev(`location.hash = '#money/list'`);
  await wait(400);
  await ev(`document.querySelector('#addExpense').click()`);
  await wait(450);
  const sheetOpen = await ev(`document.querySelector('#sheet')?.classList.contains('open')`);
  ok('打开记账弹层', sheetOpen === true);
  const payload = '<img src=x onerror=window.__xss=1>';
  await ev(`(()=>{
    document.querySelector('#exAmount').value='1800';
    document.querySelector('#exTitle').value=${JSON.stringify(payload)};
    document.querySelector('#exNote').value='<b>备注</b>';
    document.querySelector('#exDate').value='2026-12-25';
    document.querySelector('#expenseForm').requestSubmit();
    return 1;
  })()`);
  await wait(600);
  const saved = await json(`JSON.stringify((JSON.parse(localStorage.getItem('jp2026.money.v1')||'{"expenses":[]}').expenses||[]).map(e=>({title:e.title,note:e.note,baseMinor:e.baseMinor,deleted:!!e.deleted})))`);
  const addedRec = Array.isArray(saved) ? saved.find(e => e.baseMinor === 1800) : null;
  ok('写入本地账本', Array.isArray(saved) && !!addedRec, JSON.stringify(saved));
  ok('标题按原文保存（未执行 HTML）', addedRec?.title === payload);
  const xss = await ev(`window.__xss === 1`);
  ok('未执行注入脚本', xss !== true);
  const imgInDom = await ev(`!!document.querySelector('#moneyListRows img')`);
  ok('列表中按文本显示而非 HTML', imgInDom === false);

  current = 'reload';
  await send('Page.reload');
  await wait(900);
  await ev(`location.hash = '#money/list'`);
  await wait(400);
  const afterReload = await json(`JSON.stringify({rows:document.querySelectorAll('#moneyListRows .money-row').length,hasSaved:[...document.querySelectorAll('#moneyListRows .money-title')].some(x=>x.textContent===${JSON.stringify(payload)})})`);
  ok('刷新后账目仍在', afterReload && afterReload.rows >= 2 && afterReload.hasSaved === true, JSON.stringify(afterReload));

  // 3. 删除与撤销
  console.log('删除与撤销');
  current = 'delete';
  await ev(`(()=>{
    const rows=[...document.querySelectorAll('#moneyListRows .money-row')];
    const row=rows.find(r=>(r.querySelector('.money-title')||{}).textContent===${JSON.stringify(payload)});
    const btn=row&&row.closest('.swipe-wrap')?.querySelector('[data-del]');
    if(btn) btn.click();
    return btn ? 1 : 0;
  })()`);
  await wait(400);
  const del = await json(`JSON.stringify((()=>{const e=JSON.parse(localStorage.getItem('jp2026.money.v1')).expenses.find(x=>x.title===${JSON.stringify(payload)});return {deleted:!!e&&e.deleted===true,undo:!!document.querySelector('#toastAction')}})())`);
  ok('删除写入墓碑并显示撤销', del && del.deleted === true && del.undo === true, JSON.stringify(del));
  await ev(`document.querySelector('#toastAction').click()`);
  await wait(400);
  const undone = await ev(`(()=>{const e=JSON.parse(localStorage.getItem('jp2026.money.v1')).expenses.find(x=>x.title===${JSON.stringify(payload)});return e&&e.deleted===false})()`);
  ok('撤销后恢复', undone === true);

  // 4. 双人结算：A 付 5000 平分，应显示 B 应付 A 2500
  console.log('结算');
  current = 'settle';
  await ev(`(()=>{
    const m=JSON.parse(localStorage.getItem('jp2026.money.v1'));
    m.expenses=[{id:'s1',kind:'expense',category:'food',currency:'JPY',amountMinor:5000,rate:1,baseMinor:5000,payer:'m1',split:{mode:'equal',aMinor:2500,bMinor:2500},date:'2026-12-25',title:'结算测试',note:'',createdAt:1,updatedAt:1,updatedBy:'m1',deleted:false,deletedAt:null}];
    localStorage.setItem('jp2026.money.v1',JSON.stringify(m));
    location.hash='#money/settle';
    return 1;
  })()`);
  await wait(300);
  await send('Page.reload');
  await wait(900);
  const settle = await json(`JSON.stringify({net:document.querySelector('#moneySettleNet').textContent.replace(/\\s+/g,' ').trim(),stats:document.querySelector('#moneySettleStats').textContent.replace(/\\s+/g,' ').trim()})`);
  ok('结算显示 旅伴 应付 嘉琪 ¥2,500', settle && /旅伴\s*应付\s*嘉琪/.test(settle.net) && /¥2,500/.test(settle.net), JSON.stringify(settle));

  // 4b. 记录转账后双方结清，且转账不增加总支出
  current = 'transfer';
  await ev(`document.querySelector('[data-transfer]').click()`);
  await wait(450);
  await ev(`(()=>{document.querySelector('#trAmount').value='2500';document.querySelector('#transferForm').requestSubmit();return 1})()`);
  await wait(500);
  const tr = await json(`JSON.stringify({rows:JSON.parse(localStorage.getItem('jp2026.money.v1')).expenses.map(e=>({kind:e.kind,base:e.baseMinor})),net:document.querySelector('#moneySettleNet').textContent.replace(/\\s+/g,' ').trim(),total:document.querySelector('#moneyTotal').textContent})`);
  ok('转账写入账本', tr && tr.rows.some(e => e.kind === 'transfer' && e.base === 2500), JSON.stringify(tr));
  ok('转账后已结清且总支出不变', tr && /已结清/.test(tr.net) && tr.total === '¥5,000', JSON.stringify(tr));

  // 5. 离线打开本地单文件
  console.log('离线单文件');
  current = 'offline-file';
  await send('Network.emulateNetworkConditions', {offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  const fileUrl = pathToFileURL(path.join(__dirname, '..', '日本行程-2026.html')).href + '#days';
  await send('Page.navigate', {url: fileUrl});
  await wait(1200);
  const offline = await json(`JSON.stringify({tab:document.body.dataset.tab,dayCards:document.querySelectorAll('#dayView .day-card').length,strip:document.querySelectorAll('#dayStrip button').length,tabs:document.querySelectorAll('.tabbar button').length})`);
  ok('断网直接打开根目录 HTML 可用', offline && offline.tab === 'days' && offline.dayCards === 1 && offline.strip === 11 && offline.tabs === 4, JSON.stringify(offline));
  await send('Network.emulateNetworkConditions', {offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1});

  if (problems.length) {
    console.log('\n发现问题：');
    [...new Set(problems)].forEach(p => console.log(' - ' + p));
  }
  const failed = results.filter(r => !r.cond);
  console.log(`\n${results.length - failed.length}/${results.length} 项通过${failed.length ? '，有失败' : ''}`);
  if (failed.length || problems.length) process.exitCode = 1;

  ws.close();
  chrome.kill();
})().catch(e => { console.error(e); process.exit(1); });
