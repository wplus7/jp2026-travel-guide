// 开发用：用 Chrome DevTools Protocol 按 390x844 手机视口截图各标签页 / 弹层，
// 同时检查横向溢出与 console error。
//
// 用法:
//   node scripts/shot.js days map analysis money money/list money/settle tips check
//   node scripts/shot.js --dark days money money/list
//   node scripts/shot.js --demo money money/list money/settle sheet
//   node scripts/shot.js days:3 map:3
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:8765/index.html';
const OUT = path.join(__dirname, '..', 'analysis', 'shots');
const PORT = 9223;
const wait = ms => new Promise(r => setTimeout(r, ms));

const argv = process.argv.slice(2);
const DARK = argv.includes('--dark');
const DEMO = argv.includes('--demo');
const args = argv.filter(a => !a.startsWith('--'));
const list = args.length ? args : ['days', 'map', 'analysis', 'money', 'money/list', 'money/settle', 'tips', 'check'];

const DEMO_MONEY = {
  schema: 1, roomId: null, roomCode: null,
  members: [{id:'m1', name:'嘉琪', color:'coral'}, {id:'m2', name:'旅伴', color:'cobalt'}],
  rates: {JPY:1, HKD:19.4, USD:152, CNY:21.2}, ratesUpdatedAt: '2026-12-09',
  budget: {totalJPY: 120000, categories: {}},
  settingsUpdatedAt: 1,
  expenses: [
    {id:'d1', kind:'expense', category:'transit', currency:'HKD', amountMinor:328000, rate:19.4, baseMinor:63632,
     payer:'m1', split:{mode:'equal', aMinor:31816, bMinor:31816}, date:'2026-12-24', title:'香港 → 札幌 机票',
     note:'含行李', createdAt:1, updatedAt:1, updatedBy:'m1', deleted:false, deletedAt:null},
    {id:'d2', kind:'expense', category:'stay', currency:'JPY', amountMinor:42000, rate:1, baseMinor:42000,
     payer:'m1', split:{mode:'equal', aMinor:21000, bMinor:21000}, date:'2026-12-25', title:'小樽酒店 2 晚',
     note:'', createdAt:2, updatedAt:2, updatedBy:'m1', deleted:false, deletedAt:null},
    {id:'d3', kind:'expense', category:'food', currency:'JPY', amountMinor:1800, rate:1, baseMinor:1800,
     payer:'m1', split:{mode:'equal', aMinor:900, bMinor:900}, date:'2026-12-25', title:'小樽运河咖啡',
     note:'', createdAt:3, updatedAt:3, updatedBy:'m1', deleted:false, deletedAt:null},
    {id:'d4', kind:'expense', category:'food', currency:'JPY', amountMinor:6400, rate:1, baseMinor:6400,
     payer:'m2', split:{mode:'equal', aMinor:3200, bMinor:3200}, date:'2026-12-25', title:'运河食堂晚餐',
     note:'海鲜丼', createdAt:4, updatedAt:4, updatedBy:'m2', deleted:false, deletedAt:null},
    {id:'d5', kind:'expense', category:'onsen', currency:'JPY', amountMinor:3000, rate:1, baseMinor:3000,
     payer:'m2', split:{mode:'equal', aMinor:1500, bMinor:1500}, date:'2026-12-28', title:'温泉入浴',
     note:'', createdAt:5, updatedAt:5, updatedBy:'m2', deleted:false, deletedAt:null},
    {id:'d6', kind:'transfer', category:'settle', currency:'JPY', amountMinor:10000, rate:1, baseMinor:10000,
     payer:'m2', split:{mode:'custom', aMinor:10000, bMinor:0}, date:'2026-12-30', title:'转账给嘉琪',
     note:'现金结清一部分', createdAt:6, updatedAt:6, updatedBy:'m2', deleted:false, deletedAt:null}
  ]
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (DARK) await wait(0);
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${path.join(__dirname, '..', 'analysis', DARK ? 'cdp-profile-dark' : 'cdp-profile')}`,
    'about:blank'
  ], { stdio: 'ignore' });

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
      const text = m.params.args.map(a => a.value ?? a.description ?? '').join(' ');
      problems.push(`[${current}] console.error: ${text.slice(0, 300)}`);
    }
  };
  const send = (method, params = {}) => new Promise(res => {
    const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    return r.result?.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: Number(process.env.H) || 844, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: 'portraitPrimary', angle: 0 }
  });
  if (DARK) {
    await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'dark'}]});
  }
  await send('Page.navigate', {url: BASE + '#days'});
  await wait(700);
  await evaluate(`try{localStorage.setItem('jp2026.theme', ${JSON.stringify(DARK ? 'dark' : 'light')})}catch(e){}`);
  await send('Page.reload');
  await wait(800);

  let demoLoaded = false;
  for (const arg of list) {
    current = arg;
    const isSheet = arg === 'sheet';
    const [tab, dayIdx] = (isSheet ? 'money' : arg).split(':');
    await evaluate(`document.querySelector('#sheetClose')?.click()`);
    await wait(320);
    await send('Page.navigate', {url: `${BASE}#${tab}`});
    await wait(800);
    if (DEMO && !demoLoaded) {
      await evaluate(`localStorage.setItem('jp2026.money.v1', ${JSON.stringify(JSON.stringify(DEMO_MONEY))})`);
      await send('Page.reload');
      await wait(900);
      demoLoaded = true;
    }
    if (dayIdx !== undefined) {
      await evaluate(`document.querySelector('[data-map="${dayIdx}"]')?.click()`);
      await wait(450);
    }
    if (isSheet) {
      await evaluate(`document.querySelector('#addExpense')?.click()`);
      await wait(500);
    }
    const metrics = await evaluate(`JSON.stringify({sw:document.documentElement.scrollWidth,iw:innerWidth,tab:document.body.dataset.tab})`);
    let m = {};
    try { m = JSON.parse(metrics); } catch (e) {}
    if (m.sw && m.sw > m.iw + 1) problems.push(`[${arg}] horizontal overflow: scrollWidth ${m.sw} > ${m.iw}`);

    const name = (DARK ? 'dark-' : '') + arg.replace(/[/:]/g, '-');
    const r = await send('Page.captureScreenshot', {format: 'png', fromSurface: true});
    if (!r.result?.data) { console.error('no data', arg, JSON.stringify(r).slice(0, 200)); continue; }
    fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
    console.log('shot', name, m.sw ? `(scrollWidth ${m.sw})` : '');
  }

  if (problems.length) {
    console.log('\n发现问题：');
    [...new Set(problems)].forEach(p => console.log(' - ' + p));
    process.exitCode = 1;
  } else {
    console.log('\n未发现 console error 或横向溢出。');
  }
  ws.close();
  chrome.kill();
})().catch(e => { console.error(e); process.exit(1); });
