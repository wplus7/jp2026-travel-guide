// 开发用：用 Chrome DevTools Protocol 按 390x844 手机视口截图各标签页
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:8765/index.html';
const OUT = path.join(__dirname, '..', 'analysis', 'shots');
const PORT = 9223;
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${path.join(__dirname, '..', 'analysis', 'cdp-profile')}`,
    'about:blank'
  ], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      wsUrl = list[0]?.webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch {}
    await wait(300);
  }
  if (!wsUrl) { chrome.kill(); throw new Error('CDP not ready'); }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise(res => {
    const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  });

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: Number(process.env.H) || 844, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: 'portraitPrimary', angle: 0 }
  });

  const args = process.argv.slice(2).length ? process.argv.slice(2) : ['days', 'map', 'route', 'tips', 'check'];
  for (const arg of args) {
    const [tab, dayIdx] = arg.split(':');
    await send('Page.navigate', { url: `${BASE}#${tab}` });
    await wait(1100);
    if (dayIdx !== undefined) {
      await send('Runtime.evaluate', { expression: `document.querySelector('[data-map="${dayIdx}"]')?.click()` });
      await wait(500);
    }
    const name = dayIdx !== undefined ? `${tab}${dayIdx}` : tab;
    const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    if (!r.result?.data) { console.error('no data', arg, JSON.stringify(r).slice(0, 200)); continue; }
    fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
    console.log('shot', name);
  }
  ws.close();
  chrome.kill();
})();
