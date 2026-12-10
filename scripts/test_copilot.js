// 开发用：CDP 无头浏览器测试 v0.4.0 行程管家（overlay / patch / memory）。
// 前置：在 web/ 目录运行 `python -m http.server 8765`。
// 用法：node scripts/test_copilot.js
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:8765/_copilot-test.html';
const TEST_HTML = path.join(__dirname, '..', 'web', '_copilot-test.html');
const OUT = path.join(__dirname, '..', 'analysis', 'shots');
const PORT = 9225;
const wait = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, ok, extra = '') {
  if (ok) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // 测试始终跑本地模式：线上配置可能已开启 revisions / agent，
  // 真实网络与房间状态不应影响确定性回归。
  const built = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  const syncLine = built.match(/const SYNC = \{[^\n]*\};/);
  if (!syncLine) throw new Error('built HTML missing const SYNC line');
  fs.writeFileSync(TEST_HTML, built.replace(syncLine[0], 'const SYNC = {};'));
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${path.join(__dirname, '..', 'analysis', 'cdp-copilot')}`,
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
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      problems.push('exception: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      problems.push('console.error: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    }
  };
  const send = (method, params = {}) => new Promise(res => {
    const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (r.result?.exceptionDetails) {
      const d = r.result.exceptionDetails;
      throw new Error(d.exception?.description || d.text || 'eval error');
    }
    return r.result?.result?.value;
  };
  const shot = async name => {
    const r = await send('Page.captureScreenshot', {format: 'png', fromSurface: true});
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
    console.log('  shot ' + name + '.png');
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    screenOrientation: {type: 'portraitPrimary', angle: 0}
  });
  await send('Page.navigate', {url: BASE + '#days'});
  await wait(900);
  await evaluate(`['jp2026.overlay.v2','jp2026.overlay.v2','jp2026.memories.v1','jp2026.agent.chat.v1','jp2026.locks.v1'].forEach(k=>localStorage.removeItem(k))`);
  await send('Page.reload');
  await wait(900);

  console.log('\n[1] 基础加载与视觉');
  check('Copilot 函数已加载', await evaluate(`typeof openCopilot==='function' && typeof validatePatch==='function'`));
  check('AI 悬浮按钮存在', await evaluate(`!!document.querySelector('#aiFab')`));
  check('出发前确认卡显示 5 项', await evaluate(`document.querySelector('#pendingCount').textContent.trim()==='5 项'`));
  check('首日页无横向溢出', await evaluate(`document.documentElement.scrollWidth<=innerWidth+1`));
  await shot('v040-days');

  console.log('\n[2] 本地对话 → 方案预览 → 应用 → 撤销');
  await evaluate(`document.querySelector('#aiFab').click()`);
  await wait(600);
  check('管家弹层打开', await evaluate(`document.querySelector('#sheet').classList.contains('agent') && document.querySelector('#sheet').classList.contains('open')`));
  check('五个页签', await evaluate(`document.querySelectorAll('[data-agent-view]').length===5`));
  check('聊天输入框 16px（iOS 不放大）', await evaluate(`getComputedStyle(document.querySelector('#aiInput')).fontSize==='16px'`));
  check('视口禁止自动缩放', await evaluate(`/maximum-scale=1/.test(document.querySelector('meta[name="viewport"]').content)`));
  await shot('v040-agent-chat');
  await evaluate(`document.querySelectorAll('[data-state-chip]')[0].click()`);
  await wait(900);
  check('生成 1 条新增预览', await evaluate(`document.querySelectorAll('.pd-row.add').length===1`));
  check('预览含回酒店休息', await evaluate(`document.querySelector('.patch-preview')?.textContent.includes('回酒店休息')`));
  await shot('v040-agent-preview');
  await evaluate(`document.querySelector('[data-preview-apply]').click()`);
  await wait(500);
  check('overlay 已保存 1 个 patch', await evaluate(`JSON.parse(localStorage.getItem('jp2026.overlay.v2')).patches.length===1`));
  check('时间线出现休息项', await evaluate(`document.querySelector('#dayView').textContent.includes('回酒店休息 60–90 分钟')`));
  await evaluate(`document.querySelector('#sheetClose').click()`);
  await wait(500);
  check('当天出现已调整横幅', await evaluate(`!!document.querySelector('.day-patch')`));
  await shot('v040-days-patched');
  await evaluate(`document.querySelector('[data-undo-patch]').click()`);
  await wait(400);
  check('撤销后休息项消失', await evaluate(`!document.querySelector('#dayView').textContent.includes('回酒店休息 60–90 分钟')`));
  check('撤销状态已写入', await evaluate(`!!JSON.parse(localStorage.getItem('jp2026.overlay.v2')).patches[0].undoneAt`));

  console.log('\n[3] 校验器拒绝锁定项 / 编造 ID');
  const locked = await evaluate(`JSON.stringify((()=>{const it=DAYS[0].items.find(x=>x.locked);return validatePatch({ops:[{op:'remove',date:DAYS[0].date,id:it.id}]});})())`);
  check('锁定项被拒绝', !JSON.parse(locked).ok && JSON.parse(locked).errors.join('').includes('锁定'), locked.slice(0, 160));
  const movable = await evaluate(`JSON.stringify((()=>{const it=DAYS[2].items.find(x=>String(x.title).includes('羽田机场'));const r=validatePatch({scope:'day',target:{date:DAYS[2].date},ops:[{op:'update_transport',date:DAYS[2].date,id:it.id,transport:{mode:'rail',from:'羽田机场',to:'河口湖',confidence:'estimated'}}]});return {locked:!!it.locked,ok:r.ok,errors:r.errors};})())`);
  check('未购票的城际交通可改', !JSON.parse(movable).locked && JSON.parse(movable).ok, movable.slice(0, 200));
  const ghost = await evaluate(`JSON.stringify(validatePatch({ops:[{op:'remove',date:'2026-12-24',id:'d99-99'}]}))`);
  check('不存在的 ID 被拒绝', !JSON.parse(ghost).ok);
  const badJson = await evaluate(`JSON.stringify(validatePatch({ops:[{op:'insert',date:'2026-12-24',item:{time:'25:00',title:'x'}}]}))`);
  check('非法时间被拒绝', !JSON.parse(badJson).ok);

  console.log('\n[4] 规划台：示例 → 预览 → 应用');
  await evaluate(`openCopilot('studio')`);
  await wait(500);
  await evaluate(`document.querySelector('[data-load-example]').click()`);
  await evaluate(`document.querySelector('[data-studio-validate]').click()`);
  await wait(500);
  check('规划台预览出现', await evaluate(`!!document.querySelector('.patch-preview')`));
  await shot('v040-agent-studio');
  await evaluate(`document.querySelector('[data-preview-apply]').click()`);
  await wait(400);
  check('规划台方案已应用', await evaluate(`JSON.parse(localStorage.getItem('jp2026.overlay.v2')).patches.filter(p=>!p.undoneAt).length===1`));
  check('时间线出现自由休息', await evaluate(`document.querySelector('#dayView').textContent.includes('自由休息 45 分钟')`));

  console.log('\n[5] 搜索行程');
  await evaluate(`openCopilot('search')`);
  await wait(500);
  await evaluate(`document.querySelector('#searchInput').value='迪士尼';document.querySelector('[data-search-go]').click()`);
  await wait(400);
  const hits = await evaluate(`document.querySelectorAll('[data-search-jump]').length`);
  check('搜索迪士尼有结果', hits > 0, String(hits));
  await shot('v040-agent-search');
  await evaluate(`(()=>{const r=[...document.querySelectorAll('[data-search-jump]')].find(x=>x.querySelector('.sa'));if(r)r.click();})()`);
  await wait(500);
  check('点击结果跳到对应日期', await evaluate(`document.body.dataset.tab==='days' && state.day>=8`), String(await evaluate(`state.day`)));
  await evaluate(`openCopilot('chat')`);
  await wait(400);
  check('管家默认调整当前日期', await evaluate(`+document.querySelector('#agentDayPick').value===state.day`));
  await evaluate(`(()=>{const s=document.querySelector('#agentDayPick');s.value='2';s.dispatchEvent(new Event('change'));})()`);
  await wait(300);
  check('可手动切换调整日期', await evaluate(`AGENT_TARGET_DAY===2 && state.day===2`));

  console.log('\n[6] 记忆');
  await evaluate(`openCopilot('memory')`);
  await wait(500);
  await evaluate(`document.querySelector('#memInput').value='每天最多 2 个景点';document.querySelector('[data-mem-add]').click()`);
  await wait(300);
  check('记忆已写入', await evaluate(`JSON.parse(localStorage.getItem('jp2026.memories.v1')).length===1`));
  check('记忆进入上下文', await evaluate(`JSON.stringify(enabledMemories()).includes('每天最多 2 个景点')`));
  await shot('v040-agent-memory');
  await evaluate(`document.querySelector('[data-mem-toggle]').click()`);
  await wait(200);
  check('记忆可停用', await evaluate(`enabledMemories().length===0`));

  console.log('\n[6b] 锁定：房主可改 / 邮件识别');
  const lockFlow = await evaluate(`JSON.stringify((()=>{
    const it = DAYS[2].items.find(x => !x.locked && String(x.title).includes('河口湖站'));
    const op = {op:'retime', date:DAYS[2].date, id:it.id, time:'16:20'};
    const before = validatePatch({scope:'day', target:{date:DAYS[2].date}, ops:[op]});
    setLockMany([it.id], true);
    const locked = !!(DAYS[2].items.find(x=>x.id===it.id)||{}).locked;
    const after = validatePatch({scope:'day', target:{date:DAYS[2].date}, ops:[op]});
    setLockMany([it.id], false);
    const reopened = validatePatch({scope:'day', target:{date:DAYS[2].date}, ops:[op]});
    return {before:before.ok, locked, after:after.ok, reopened:reopened.ok};
  })())`);
  const lf = JSON.parse(lockFlow);
  check('房主锁定后不能改', lf.before && lf.locked && !lf.after, lockFlow.slice(0, 200));
  check('解除锁定后可再修改', lf.reopened, lockFlow.slice(0, 200));
  check('锁定写入本机', await evaluate(`!!JSON.parse(localStorage.getItem('jp2026.locks.v1')||'{}').map`));
  await evaluate(`openCopilot('locks')`);
  await wait(400);
  check('锁定页可逐项切换', await evaluate(`document.querySelectorAll('[data-lock-toggle]').length>50`));
  const btnBefore = await evaluate(`document.querySelectorAll('[data-lock-toggle]')[0].className`);
  await evaluate(`document.querySelectorAll('[data-lock-toggle]')[0].click()`);
  await wait(300);
  check('点击锁定开关即时生效', btnBefore !== await evaluate(`document.querySelectorAll('[data-lock-toggle]')[0].className`));
  await shot('v062-agent-locks');

  const scanned = await evaluate(`JSON.stringify(scanBookingText('高速巴士 预订确认\\n2026-12-26 羽田机场 → 河口湖 高速巴士\\n确认号 AB123456'))`);
  check('邮件识别出对应行程', JSON.parse(scanned).items.some(x => String(x.title).includes('羽田机场')), scanned.slice(0, 240));
  check('不误锁本地巴士', !JSON.parse(scanned).items.some(x => String(x.title).includes('周游巴士')), scanned.slice(0, 240));

  await evaluate(`openCopilot('chat')`);
  await wait(300);
  await evaluate(`sendAgent('这是高速巴士的预订确认邮件\\n2026-12-26 羽田机场 → 河口湖 高速巴士\\n确认号 AB123456')`);
  await wait(1200);
  check('对话里给出锁定提案', await evaluate(`!!document.querySelector('[data-lock-accept]')`));
  await shot('v062-agent-lock-offer');
  await evaluate(`document.querySelector('[data-lock-accept]').click()`);
  await wait(400);
  check('确认后对应行程已锁定', await evaluate(`DAYS[2].items.some(x=>String(x.title).includes('羽田机场')&&x.locked)`));
  check('锁定提案标记为已处理', await evaluate(`CHAT.some(m=>m.lockDone)`));

  console.log('\n[7] 刷新后持久化');
  await send('Page.reload');
  await wait(900);
  check('刷新后仍应用了规划台方案', await evaluate(`document.querySelector('#dayView').textContent.includes('自由休息 45 分钟')`));
  check('刷新后记忆仍在', await evaluate(`JSON.parse(localStorage.getItem('jp2026.memories.v1')).length===1`));
  check('刷新后对话仍在', await evaluate(`JSON.parse(localStorage.getItem('jp2026.agent.chat.v1')).length>=2`));

  console.log('\n[8] v0.5 稳定 ID / 跨日 / 订单 / 范围');
  check('所有活动使用 act_ 稳定 ID', await evaluate(`DAYS.every(d=>d.items.every(it=>String(it.id).startsWith('act_')))`));
  check('旧 ID 可映射到稳定 ID', await evaluate(`stableId('d01-01').startsWith('act_') && stableId('d01-01')!==DAYS[0].items[0].id ? stableId('d01-01')===DAYS[0].items.find(x=>x.legacyId==='d01-01').id : true`));

  const atomic = await evaluate(`JSON.stringify((()=>{const before=JSON.stringify(DAYS);const v=validatePatch({ops:[
    {op:'insert',date:DAYS[0].date,item:{time:'21:30',title:'原子测试',icon:'food'}},
    {op:'remove',date:DAYS[1].date,id:'act_missing'}]});
    return {ok:v.ok, unchanged:JSON.stringify(DAYS)===before};})())`);
  check('多日方案任一失败则整案不生效', !JSON.parse(atomic).ok && JSON.parse(atomic).unchanged, atomic);

  const perDay = await evaluate(`JSON.stringify((()=>{const ops=[];for(let i=0;i<13;i++)ops.push({op:'insert',date:DAYS[0].date,item:{time:'2'+(i%10)+':00',title:'上限'+i,icon:'food'}});return validatePatch({ops});})())`);
  check('单日 13 个操作被拒绝', !JSON.parse(perDay).ok && JSON.parse(perDay).errors.join('').includes('单日最多'), perDay.slice(0, 160));

  const stale = await evaluate(`JSON.stringify(validatePatch({ops:[{op:'insert',date:DAYS[0].date,item:{time:'21:00',title:'过期',icon:'food'}}],expected_revision:overlayHead()+5}))`);
  check('过期 revision 被拒绝', !JSON.parse(stale).ok && JSON.parse(stale).errors.join('').includes('版本已变化'), stale.slice(0, 160));

  const outside = await evaluate(`JSON.stringify((()=>{const it=DAYS[1].items.find(x=>!x.locked);return validatePatch({scope:'day',target:{date:DAYS[0].date},ops:[{op:'retime',date:DAYS[1].date,id:it.id,time:'10:00'}]});})())`);
  check('超出 scope 的操作被拒绝', !JSON.parse(outside).ok && JSON.parse(outside).errors.join('').includes('超出所选范围'), outside.slice(0, 160));

  const moveInfo = await evaluate(`JSON.stringify((()=>{const it=DAYS[2].items.find(x=>!x.locked);return {id:it.id,from:DAYS[2].date,to:DAYS[3].date,title:it.title};})())`);
  const mv = JSON.parse(moveInfo);
  const movePreview = await evaluate(`JSON.stringify(validatePatch({scope:'range',target:{start_date:DAYS[2].date,end_date:DAYS[3].date},ops:[{op:'move_activity',activity_id:${JSON.stringify(mv.id)},from_date:${JSON.stringify(mv.from)},to_date:${JSON.stringify(mv.to)},time:'22:15'}]}))`);
  check('跨日移动通过校验', JSON.parse(movePreview).ok, movePreview.slice(0, 200));
  await evaluate(`commitCopilotPatch({scope:'range',target:{start_date:DAYS[2].date,end_date:DAYS[3].date},title:'跨日移动测试',ops:[{op:'move_activity',activity_id:${JSON.stringify(mv.id)},from_date:${JSON.stringify(mv.from)},to_date:${JSON.stringify(mv.to)},time:'22:15'}]},'studio')`);
  await wait(400);
  check('跨日移动已生效', await evaluate(`DAYS[3].items.some(x=>x.id===${JSON.stringify(mv.id)}) && !DAYS[2].items.some(x=>x.id===${JSON.stringify(mv.id)})`));
  const movePatchId = await evaluate(`OVERLAY.patches.find(p=>p.title==='跨日移动测试').id`);
  await evaluate(`undoCopilotPatch(${JSON.stringify(movePatchId)})`);
  await wait(400);
  check('跨日移动可撤销', await evaluate(`DAYS[2].items.some(x=>x.id===${JSON.stringify(mv.id)}) && !DAYS[3].items.some(x=>x.id===${JSON.stringify(mv.id)})`));

  const bid = await evaluate(`ITIN.bookings[0].booking_id`);
  const bstat = await evaluate(`effectiveBookings()[0].status`);
  const bookingPreview = await evaluate(`JSON.stringify(validatePatch({ops:[{op:'update_booking_status',booking_id:${JSON.stringify(bid)},status:'reported_delay',source:'reported',note:'测试延误'}]}))`);
  check('订单状态变更通过校验', JSON.parse(bookingPreview).ok, bookingPreview.slice(0, 200));
  await evaluate(`commitCopilotPatch({title:'订单状态测试',ops:[{op:'update_booking_status',booking_id:${JSON.stringify(bid)},status:'reported_delay',source:'reported',note:'测试延误'}]},'studio')`);
  await wait(400);
  check('订单状态已覆盖显示', await evaluate(`effectiveBookings()[0].status==='reported_delay' && effectiveBookings()[0].statusNote==='测试延误'`), 'was ' + bstat);
  check('订单状态改动可被 diff 识别', await evaluate(`diffPatch(OVERLAY.patches.find(p=>p.title==='订单状态测试')).rows.some(r=>r.type==='booking')`));

  const scopeCtx = await evaluate(`JSON.stringify((()=>{AGENT_SCOPE='range';AGENT_RANGE_START=1;AGENT_RANGE_END=3;const c=agentContext('t');AGENT_SCOPE='day';return {scope:c.scope,days:c.days.length,start:c.target.start_date,end:c.target.end_date};})())`);
  check('范围上下文只含选中的 3 天', JSON.parse(scopeCtx).days === 3 && JSON.parse(scopeCtx).scope === 'range', scopeCtx);

  check('补交通快捷指令默认剩余全程', await evaluate(`AGENT_CHIPS.find(c=>c.label==='帮我补交通').scope==='remaining'`));

  const briefCtx = await evaluate(`JSON.stringify((()=>{MONEY.brief='测试偏好：尽量坐 JR，少打车';const c=agentContext('brief-test');MONEY.brief='';return {len:c.trip_brief.length,days:(c.trip_brief.match(/^### Day /gm)||[]).length,hasPref:c.trip_brief.includes('测试偏好'),gaps:c.transport_gaps.length};})())`);
  const bc = JSON.parse(briefCtx);
  check('全量简报覆盖 11 天与长期偏好', bc.days === 11 && bc.hasPref && bc.len > 3000, briefCtx.slice(0, 200));

  const trItem = JSON.parse(await evaluate(`JSON.stringify((()=>{for(const d of DAYS){const it=d.items.find(x=>!x.locked&&!x.transport&&!isItemDone(d.date,x.id)&&x.status!=='done');if(it)return {id:it.id,title:it.title,date:d.date};}return null;})())`));
  const trOp = `{op:'update_transport',date:${JSON.stringify(trItem.date)},id:${JSON.stringify(trItem.id)},transport:{mode:'JR',from:'新千岁机场',to:'小樽站',depart:'14:10',arrive:'15:25',duration_min:75,cost_jpy:2350,status:'planned',confidence:'estimated'}}`;
  const trPreview = await evaluate(`JSON.stringify(validatePatch({ops:[${trOp}]}))`);
  check('结构化交通方案通过校验', JSON.parse(trPreview).ok, trPreview.slice(0, 200));
  await evaluate(`commitCopilotPatch({title:'交通测试',ops:[${trOp}]},'studio')`);
  await wait(400);
  const trApplied = JSON.parse(await evaluate(`JSON.stringify((()=>{const it=DAYS.flatMap(d=>d.items).find(x=>x.id===${JSON.stringify(trItem.id)});const tr=it&&it.transport;return {has:!!it,tr:tr||null,html:tr?transportCardHTML(tr):''};})())`));
  check('结构化交通已写入并渲染', !!(trApplied.tr && trApplied.tr.mode === 'JR' && trApplied.html.includes('JR')), JSON.stringify(trApplied).slice(0, 300));

  const mdSafe = JSON.parse(await evaluate(`JSON.stringify((()=>{const html=agentMd('**重点**\\n- 12/26 河口湖\\n<img src=x onerror=alert(1)>');return {bold:html.includes('<strong>'),img:html.includes('<img'),list:html.includes('<li>'),esc:html.includes('&lt;img')};})())`));
  check('回答 Markdown 安全渲染', mdSafe.bold && !mdSafe.img && mdSafe.list && mdSafe.esc, JSON.stringify(mdSafe));

  const v3 = JSON.parse(await evaluate(`JSON.stringify((()=>{const r=normalizeAgentResult({schema_version:3,mode:'research',reply_markdown:'**A**',audit:[{severity:'warn',title:'缺口'}],candidates:[{name:'JR',duration_min:80,cost_jpy:3000,pros:['稳'],confidence:'estimated'}],open_tasks:['确认'],citations:[{title:'JR东日本',url:'https://www.jreast.co.jp/'}],warnings:['未联网'],proposal:null});return {mode:r.mode,text:r.text,audit:r.audit.length,cand:r.candidates.length,tasks:r.openTasks.length,cites:r.citations.length};})())`));
  check('v3 结构化回答可解析', v3.mode === 'research' && v3.text.includes('**A**') && v3.audit === 1 && v3.cand === 1 && v3.tasks === 1 && v3.cites === 1, JSON.stringify(v3));

  const clamp = JSON.parse(await evaluate(`JSON.stringify((()=>{const p=mergeAgentPatch({scope:'full',target:{start_date:DAYS[0].date,end_date:DAYS[DAYS.length-1].date},proposal_id:'x',ops:[]},'day',{date:DAYS[0].date},overlayHead(),'r1');return {ok:p.scope==='day'&&p.target.date===DAYS[0].date&&p.expected_revision===overlayHead(),scope:p.scope};})())`));
  check('模型不能自行扩大 scope', clamp.ok, JSON.stringify(clamp));

  const idx = JSON.parse(await evaluate(`JSON.stringify((()=>{const c=agentContext('idx');return {n:c.activity_index.length,total:DAYS.reduce((a,d)=>a+d.items.length,0),locked:c.activity_index.some(x=>x.locked)};})())`));
  check('上下文含全量活动索引', idx.n === idx.total && idx.n > 60 && idx.locked, JSON.stringify(idx));

  const localQ = await evaluate(`localAskReply('12/26 怎么去河口湖')`);
  check('本地问答能按日期查行程', String(localQ).includes('12月26日') && String(localQ).includes('河口湖'), String(localQ).slice(0, 140));

  check('意图提示区分问询/规划/应急', await evaluate(`agentModeHint('12/26 怎么去河口湖')==='research' && agentModeHint('帮我补交通')==='plan' && agentModeHint('航班取消了怎么办')==='emergency'`));

  const privateMem = await evaluate(`JSON.stringify((()=>{const m=normalizeMemory({id:'mem_private_test',text:'私人记忆',scope:'private',owner:memberId(),createdAt:Date.now(),updatedAt:Date.now()});MEMORIES.push(m);return {record:memoryRecord(m),visible:enabledMemories().some(x=>x.id==='mem_private_test')};})())`);
  check('私人记忆不进入同步记录', JSON.parse(privateMem).record === null, privateMem);
  check('私人记忆只对本人可见', JSON.parse(privateMem).visible === true);

  const overflow = await evaluate(`document.documentElement.scrollWidth>innerWidth+1`);
  check('无横向溢出', !overflow);

  console.log('\n结果：' + pass + ' / ' + (pass + fail) + ' 通过');
  if (problems.length) {
    console.log('\n运行时问题：');
    [...new Set(problems)].forEach(p => console.log('  - ' + p));
  }
  if (fail || problems.length) process.exitCode = 1;
  ws.close();
  chrome.kill();
  try { fs.unlinkSync(TEST_HTML); } catch {}
})().catch(e => { console.error(e); process.exit(1); });
