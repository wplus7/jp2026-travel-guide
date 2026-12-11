// 开发用：Edge Function 纯校验逻辑测试。
// 用法：node --experimental-strip-types scripts/test_agent_server.js
// 不联网、不部署；只验证服务端整案校验、范围上限、锁定/已完成与 ID 检查。
const path = require('path');
const { pathToFileURL } = require('url');

globalThis.Deno = { env: { get: () => '' }, serve: () => {} };

let pass = 0, fail = 0;
function check(name, ok, extra = '') {
  if (ok) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); }
}

(async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '..', 'supabase/functions/agent/index.ts')).href);
  const {
    cleanContext, validateProposal, validationContext, buildAudit,
    cleanChecklistOps, scrubChecklistClaims
  } = mod;

  const context = cleanContext({
    trip_brief: '# 测试行程',
    preferences: '尽量坐 JR',
    days: [
      { date: '2026-12-24', city: '小樽', items: [] },
      { date: '2026-12-25', city: '小樽', items: [] },
      { date: '2026-12-26', city: '河口湖', items: [] }
    ],
    activity_index: [
      { id: 'act_a', date: '2026-12-24', title: 'A', locked: false, done: false },
      { id: 'act_locked', date: '2026-12-24', title: '锁定航班', locked: true, done: false },
      { id: 'act_done', date: '2026-12-24', title: '已完成', locked: false, done: true },
      { id: 'act_b', date: '2026-12-25', title: 'B', locked: false, done: false },
      { id: 'act_c', date: '2026-12-26', title: 'C', locked: false, done: false }
    ],
    bookings: [
      { booking_id: 'bk1', title: '航班', status: 'confirmed', date: '2026-12-24', start: '10:00', end: '12:00', locked: true },
      { booking_id: 'bk_open', title: '巴士', status: 'pending', date: '2026-12-26', start: '12:05', end: '14:40', locked: false }
    ],
    transport_gaps: [{ date: '2026-12-26', type: 'intercity', title: '小樽 → 河口湖', detail: '缺交通' }]
  });
  const ownerContext = cleanContext({
    days: context.days,
    activity_index: context.activity_index,
    bookings: context.bookings,
    locks: { owner: 'm1', member_id: 'm1', can_override: true }
  });

  const req = (scope, target) => ({
    proposalId: 'p_test', scope, target, baseVersion: '0.6.0+test', expectedRevision: 0
  });
  const run = (proposal, scope, target) =>
    validateProposal(proposal, validationContext(context, scope, target), req(scope, target));
  const runOwner = (proposal, scope, target) =>
    validateProposal(proposal, validationContext(ownerContext, scope, target), req(scope, target));

  const day = { date: '2026-12-24' };
  const ok = run({ ops: [
    { op: 'insert', date: '2026-12-24', item: { time: '15:00', title: '休息 30 分钟' } }
  ] }, 'day', day);
  check('合法新增通过并分配稳定 ID', ok.status === 'valid' && /^act_/.test(ok.proposal.ops[0].item.id));
  check('方案 scope/target 由请求决定', ok.proposal.scope === 'day' && ok.proposal.target.date === '2026-12-24');
  check('未知新增费用保持 null', ok.proposal.estimated_extra_cost_jpy === null);

  const mixed = run({ ops: [
    { op: 'insert', date: '2026-12-24', item: { time: '15:00', title: '合法项' } },
    { op: 'remove', date: '2026-12-24', id: 'act_missing' }
  ] }, 'day', day);
  check('任一操作无效则整案拒绝（不静默丢弃）', mixed.status === 'rejected' && mixed.proposal === null,
    JSON.stringify(mixed.errors));

  const outside = run({ ops: [
    { op: 'retime', date: '2026-12-25', id: 'act_b', time: '10:00' }
  ] }, 'day', day);
  check('超出 scope 的操作被拒绝', outside.status === 'rejected' && outside.errors.join('').includes('超出所选范围'),
    JSON.stringify(outside.errors));

  const locked = run({ ops: [
    { op: 'remove', date: '2026-12-24', id: 'act_locked' }
  ] }, 'day', day);
  check('锁定项不能移动/删除', locked.status === 'rejected' && locked.errors.join('').includes('锁定'),
    JSON.stringify(locked.errors));

  const done = run({ ops: [
    { op: 'retime', date: '2026-12-24', id: 'act_done', time: '10:00' }
  ] }, 'day', day);
  check('已完成项不能改时间', done.status === 'rejected' && done.errors.join('').includes('已完成'),
    JSON.stringify(done.errors));

  const ghost = run({ ops: [
    { op: 'remove', date: '2026-12-24', id: 'act_ghost' }
  ] }, 'day', day);
  check('编造活动 ID 被拒绝', ghost.status === 'rejected' && ghost.errors.join('').includes('找不到行程项'),
    JSON.stringify(ghost.errors));

  const badAfter = run({ ops: [
    { op: 'insert', date: '2026-12-24', after: 'act_ghost', item: { time: '15:00', title: 'X' } }
  ] }, 'day', day);
  check('新增 after 不存在被拒绝', badAfter.status === 'rejected' && badAfter.errors.join('').includes('after'),
    JSON.stringify(badAfter.errors));

  const badTime = run({ ops: [
    { op: 'insert', date: '2026-12-24', item: { time: '25:00', title: 'X' } }
  ] }, 'day', day);
  check('非法时间被拒绝', badTime.status === 'rejected', JSON.stringify(badTime.errors));

  const remainingOk = run({ ops: [
    { op: 'retime', date: '2026-12-25', id: 'act_b', time: '10:00' }
  ] }, 'remaining', { start_date: '2026-12-25' });
  check('剩余全程允许改后续日期', remainingOk.status === 'valid', JSON.stringify(remainingOk.errors));

  const remainingBad = run({ ops: [
    { op: 'retime', date: '2026-12-24', id: 'act_a', time: '10:00' }
  ] }, 'remaining', { start_date: '2026-12-25' });
  check('剩余全程拒绝更早日期', remainingBad.status === 'rejected' && remainingBad.errors.join('').includes('超出所选范围'),
    JSON.stringify(remainingBad.errors));

  const bookingOk = run({ ops: [
    { op: 'update_booking_status', booking_id: 'bk1', status: 'reported_delay', source: 'reported' }
  ] }, 'day', day);
  check('已知订单状态变更通过', bookingOk.status === 'valid', JSON.stringify(bookingOk.errors));

  const bookingBad = run({ ops: [
    { op: 'update_booking_status', booking_id: 'bk_ghost', status: 'reported_delay' }
  ] }, 'day', day);
  check('未知订单被拒绝', bookingBad.status === 'rejected', JSON.stringify(bookingBad.errors));

  const bookingLocked = run({ ops: [
    { op: 'update_booking', booking_id: 'bk1', start: '08:50', end: '10:25' }
  ] }, 'day', day);
  check('锁定订单改时间默认被拒绝', bookingLocked.status === 'rejected' && bookingLocked.errors.join('').includes('锁定'),
    JSON.stringify(bookingLocked.errors));

  const bookingOverride = runOwner({ ops: [
    { op: 'update_booking', booking_id: 'bk1', start: '08:50', end: '10:25', source: 'user', note: '按机票更正', unlock: true }
  ] }, 'day', day);
  check('房主事实纠错可改锁定订单并保留 unlock',
    bookingOverride.status === 'valid' && bookingOverride.proposal.ops[0].unlock === true &&
    bookingOverride.proposal.ops[0].start === '08:50',
    JSON.stringify(bookingOverride.status === 'valid' ? bookingOverride.proposal.ops : bookingOverride.errors));

  const bookingOpen = run({ ops: [
    { op: 'update_booking', booking_id: 'bk_open', start: '12:05', end: '14:40' }
  ] }, 'full', { date: '2026-12-26' });
  check('未锁定订单可直接更正起止时间', bookingOpen.status === 'valid' && bookingOpen.proposal.ops[0].end === '14:40',
    JSON.stringify(bookingOpen.errors));

  const bookingEmpty = run({ ops: [
    { op: 'update_booking', booking_id: 'bk_open' }
  ] }, 'full', { date: '2026-12-26' });
  check('订单修改必须有实际变化', bookingEmpty.status === 'rejected', JSON.stringify(bookingEmpty.errors));

  const bookingGhost = run({ ops: [
    { op: 'update_booking', booking_id: 'bk_ghost', start: '08:50' }
  ] }, 'full', { date: '2026-12-24' });
  check('未知订单修改被拒绝', bookingGhost.status === 'rejected', JSON.stringify(bookingGhost.errors));

  const lockedOwner = runOwner({ ops: [
    { op: 'retime', date: '2026-12-24', id: 'act_locked', time: '08:50', unlock: true }
  ] }, 'day', day);
  check('房主可对锁定活动做事实纠错', lockedOwner.status === 'valid' && lockedOwner.proposal.ops[0].unlock === true,
    JSON.stringify(lockedOwner.errors));

  const lockedNoOwner = run({ ops: [
    { op: 'retime', date: '2026-12-24', id: 'act_locked', time: '08:50', unlock: true }
  ] }, 'day', day);
  check('非房主带 unlock 仍被拒绝', lockedNoOwner.status === 'rejected' && lockedNoOwner.errors.join('').includes('锁定'),
    JSON.stringify(lockedNoOwner.errors));

  const unknownMode = run({ ops: [
    { op: 'replace', date: '2026-12-24', id: 'act_a', item: { time: '11:00', title: 'A2', transport: {
      mode: 'JR', from: '小樽', to: '札幌', confidence: 'estimated'
    } } }
  ] }, 'day', day);
  check('结构化交通随 replace 通过', unknownMode.status === 'valid', JSON.stringify(unknownMode.errors));

  const ckCtx = cleanContext({
    checklist: [
      { id: 'seed_0_0', group: '证件与文件', text: '护照 + 日本签证' },
      { id: 'chk_custom', group: '自定义', text: '买保险', done: true, custom: true },
      { id: '', group: 'x', text: '没有 id 应被丢弃' }
    ]
  });
  check('清单上下文保留 id / 勾选并丢弃无 id 项',
    ckCtx.checklist.length === 2 && ckCtx.checklist[1].done === true && ckCtx.checklist[1].custom === true,
    JSON.stringify(ckCtx.checklist));

  const ckOps = cleanChecklistOps([
    { op: 'add', group: '自定义', text: '带转换插头' },
    { op: 'add', text: '' },
    { op: 'update', id: 'seed_0_0', text: '护照 + 签证（已核对）' },
    { op: 'delete', id: 'chk_custom' },
    { op: 'done', id: 'seed_0_0' },
    { op: 'update', id: 'chk_ghost', text: '不存在' },
    { op: 'update', id: 'seed_0_0' },
    { op: 'bogus', id: 'seed_0_0', text: 'x' }
  ], ckCtx);
  check('清单 ops 只保留合法 add / 已知 id',
    ckOps.length === 4 && ckOps[0].op === 'add' && !ckOps.some(o => o.id === 'chk_ghost'),
    JSON.stringify(ckOps));

  const scrubbedCk = scrubChecklistClaims('我已经把护照加进清单了，也帮你删掉了旧项。');
  check('清单完成声明被改写为建议', !/加进清单|删掉/.test(scrubbedCk) && scrubbedCk.includes('清单修改建议'),
    scrubbedCk);

  const audit = buildAudit(context);
  check('服务端能从缺口生成体检', audit.length >= 1 && audit[0].title.includes('小樽'),
    JSON.stringify(audit));

  console.log('\n结果：' + pass + ' / ' + (pass + fail) + ' 通过');
  if (fail) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
