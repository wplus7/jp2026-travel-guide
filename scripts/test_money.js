#!/usr/bin/env node
/**
 * 账本纯函数测试：从模板中抽取 MONEY_PURE 区块，在 vm 中执行。
 * 用法: node scripts/test_money.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const template = fs.readFileSync(path.join(__dirname, '..', 'templates', 'template.html'), 'utf8');
const start = template.indexOf('/* MONEY_PURE_START */');
const end = template.indexOf('/* MONEY_PURE_END */');
if (start < 0 || end < 0 || end <= start) throw new Error('模板中找不到 MONEY_PURE 区块');

const code = template.slice(start + '/* MONEY_PURE_START */'.length, end);
const ctx = {console, Intl, Math, Number, String, Array, Object, Map, Set, JSON, Date};
vm.createContext(ctx);
vm.runInContext(code + `
globalThis.__T = {parseAmount, toBaseMinor, splitShares, computeBalances, categoryTotals,
  recordWins, mergeExpenses, normalizeRecord, dedupeQueue, moneyCsv, csvCell, DEC, CATS,
  DEFAULT_RATES, DEFAULT_MEMBERS, draftAmountString, draftPayerId, draftSplitMode, draftExpenseData};
`, ctx);
const T = ctx.__T;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; }
}
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  assert.strictEqual(a, b, `${label || ''} 期望 ${b}，实际 ${a}`);
}
function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label || ''} 期望 ${expected}，实际 ${actual}`);
}

console.log('金额解析与换算');
test('parseAmount: JPY 整数', () => eq(T.parseAmount('1800', 'JPY'), 1800));
test('parseAmount: JPY 拒绝小数', () => eq(T.parseAmount('18.5', 'JPY'), null));
test('parseAmount: 千分位', () => eq(T.parseAmount('1,800', 'JPY'), 1800));
test('parseAmount: HKD 两位小数', () => eq(T.parseAmount('100.5', 'HKD'), 10050));
test('parseAmount: USD 10.50', () => eq(T.parseAmount('10.50', 'USD'), 1050));
test('parseAmount: 拒绝三位小数', () => eq(T.parseAmount('1.005', 'USD'), null));
test('parseAmount: 拒绝负数', () => eq(T.parseAmount('-5', 'JPY'), null));
test('parseAmount: 拒绝空值', () => eq(T.parseAmount('', 'JPY'), null));
test('parseAmount: 拒绝 0', () => eq(T.parseAmount('0', 'JPY'), null));

test('toBaseMinor: HKD 100 @19.4 = 1940', () => eq(T.toBaseMinor(10000, 'HKD', 19.4), 1940));
test('toBaseMinor: USD 10.50 @152 = 1596', () => eq(T.toBaseMinor(1050, 'USD', 152), 1596));
test('toBaseMinor: CNY 88 @21.2 = 1866', () => eq(T.toBaseMinor(8800, 'CNY', 21.2), 1866));

console.log('分摊');
test('JPY 1001 平分 = 501 / 500', () => eq(T.splitShares(1001, 'equal'), {mode:'equal', aMinor:501, bMinor:500}));
test('HKD 1940 平分 = 970 / 970', () => eq(T.splitShares(1940, 'equal'), {mode:'equal', aMinor:970, bMinor:970}));
test('自定义 582 / 1358', () => eq(T.splitShares(1940, 'custom', 582), {mode:'custom', aMinor:582, bMinor:1358}));
test('自定义超出总额会夹取', () => eq(T.splitShares(1000, 'custom', 1500), {mode:'custom', aMinor:1000, bMinor:0}));
test('A 全付', () => eq(T.splitShares(1000, 'a'), {mode:'custom', aMinor:1000, bMinor:0}));
test('B 全付', () => eq(T.splitShares(1000, 'b'), {mode:'custom', aMinor:0, bMinor:1000}));

console.log('结算');
function exp(o) {
  return T.normalizeRecord(Object.assign({
    id: 'e1', kind: 'expense', category: 'food', currency: 'JPY',
    amountMinor: 100, rate: 1, baseMinor: 100, payer: 'm1',
    split: {mode:'equal', aMinor:50, bMinor:50}, date: '2026-12-25',
    createdAt: 1, updatedAt: 1, updatedBy: 'm1'
  }, o));
}
test('A 付 5000 平分 → B 欠 2500', () => {
  const b = T.computeBalances([exp({baseMinor:5000, amountMinor:5000, split:{mode:'equal', aMinor:2500, bMinor:2500}})]);
  eq(b.spent, 5000);
  eq(b.paid.m1, 5000);
  eq(b.owed.m2, 2500);
  eq(b.net.m1, 2500);
  eq(b.net.m2, -2500);
  eq(b.net.m1 + b.net.m2, 0);
});
test('双方各自付款后净额正确', () => {
  const b = T.computeBalances([
    exp({id:'a', baseMinor:3000, amountMinor:3000, split:{mode:'equal', aMinor:1500, bMinor:1500}}),
    exp({id:'b', baseMinor:1000, amountMinor:1000, payer:'m2', split:{mode:'equal', aMinor:500, bMinor:500}})
  ]);
  eq(b.spent, 4000);
  eq(b.paid, {m1:3000, m2:1000});
  eq(b.owed, {m1:2000, m2:2000});
  eq(b.net, {m1:1000, m2:-1000});
});
test('B→A 转账 2000 后归零，且不计入支出', () => {
  const rows = [
    exp({id:'a', baseMinor:4000, amountMinor:4000, split:{mode:'equal', aMinor:2000, bMinor:2000}}),
    exp({id:'t', kind:'transfer', category:'settle', payer:'m2', baseMinor:2000, amountMinor:2000,
         split:{mode:'custom', aMinor:2000, bMinor:0}})
  ];
  const b = T.computeBalances(rows);
  eq(b.spent, 4000, '转账不应计入总支出');
  eq(b.net.m1, 0);
  eq(b.net.m2, 0);
  eq(b.paid.m2, 2000, '转账付款人应增加 paid');
  eq(b.owed.m1, 4000, '转账接收人应增加 owed');
  eq(b.net.m1 + b.net.m2, 0);
});
test('删除的记录被忽略', () => {
  const b = T.computeBalances([exp({deleted:true, baseMinor:5000})]);
  eq(b.spent, 0);
  eq(b.net, {m1:0, m2:0});
});
test('共同支付计入总支出与分类，但不计入个人垫付与结算', () => {
  const b = T.computeBalances([
    exp({id:'a', baseMinor:5000, amountMinor:5000, split:{mode:'equal', aMinor:2500, bMinor:2500}}),
    exp({id:'j', baseMinor:3000, amountMinor:3000, payer:'joint', split:{mode:'equal', aMinor:1500, bMinor:1500}})
  ]);
  eq(b.spent, 8000);
  eq(b.joint, 3000);
  eq(b.paid, {m1:5000, m2:0});
  eq(b.paidTrip, {m1:5000, m2:0});
  eq(b.owed, {m1:2500, m2:2500});
  eq(b.net, {m1:2500, m2:-2500});
  eq(b.net.m1 + b.net.m2, 0);
});
test('只有共同支付时双方净额为 0', () => {
  const b = T.computeBalances([
    exp({id:'j1', baseMinor:2400, amountMinor:2400, payer:'joint', split:{mode:'custom', aMinor:2000, bMinor:400}}),
    exp({id:'j2', baseMinor:1000, amountMinor:1000, payer:'joint', split:{mode:'equal', aMinor:500, bMinor:500}})
  ]);
  eq(b.spent, 3400);
  eq(b.joint, 3400);
  eq(b.net, {m1:0, m2:0});
  eq(T.categoryTotals([
    exp({id:'j1', baseMinor:2400, amountMinor:2400, payer:'joint'}),
    exp({id:'j2', category:'transit', baseMinor:1000, amountMinor:1000, payer:'joint'})
  ]), {food:2400, transit:1000});
});
test('分类小计排除转账与结算', () => {
  const cats = T.categoryTotals([
    exp({id:'f', category:'food', baseMinor:1200}),
    exp({id:'t', category:'transit', baseMinor:800}),
    exp({id:'x', kind:'transfer', category:'settle', baseMinor:900}),
    exp({id:'d', category:'food', baseMinor:500, deleted:true})
  ]);
  eq(cats, {food:1200, transit:800});
});

console.log('LWW / 队列');
test('记录较新者胜出', () => eq(T.recordWins({updatedAt:1, updatedBy:'m1'}, {updatedAt:2, updatedBy:'m2'}), true));
test('记录较旧者不覆盖', () => eq(T.recordWins({updatedAt:3, updatedBy:'m1'}, {updatedAt:2, updatedBy:'m2'}), false));
test('时间相同按 updatedBy 决胜', () => {
  eq(T.recordWins({updatedAt:3, updatedBy:'m1'}, {updatedAt:3, updatedBy:'m2'}), true);
  eq(T.recordWins({updatedAt:3, updatedBy:'m2'}, {updatedAt:3, updatedBy:'m1'}), false);
});
test('mergeExpenses 合并新增并保留较新', () => {
  const out = T.mergeExpenses(
    [{id:'a', updatedAt:5, updatedBy:'m1', title:'local'}],
    [{id:'a', updatedAt:4, updatedBy:'m2', title:'old'}, {id:'b', updatedAt:1, updatedBy:'m1', title:'new'}]
  );
  eq(out.find(x => x.id === 'a').title, 'local');
  eq(out.find(x => x.id === 'b').title, 'new');
});
test('队列按 rec_id 去重保留最新', () => {
  const q = T.dedupeQueue([
    {rec_id:'a', updated_at:1}, {rec_id:'b', updated_at:2}, {rec_id:'a', updated_at:3}
  ]);
  eq(q.length, 2);
  eq(q.find(x => x.rec_id === 'a').updated_at, 3);
});

console.log('导入 / 导出');
test('normalizeRecord 修复非法字段', () => {
  const e = T.normalizeRecord({id:'x', category:'nope', currency:'EUR', amountMinor:'12.6', baseMinor:13,
    payer:'m3', split:{mode:'custom', aMinor:99, bMinor:0}, date:'bad'});
  eq(e.category, 'other');
  eq(e.currency, 'JPY');
  eq(e.amountMinor, 13);
  eq(e.payer, 'm1');
  eq(e.split.aMinor, 13);
  eq(e.split.bMinor, 0);
  eq(e.date, '');
});
test('normalizeRecord 保留共同支付付款人，转账仍归个人', () => {
  const e = T.normalizeRecord({id:'j', kind:'expense', payer:'joint', baseMinor:100, amountMinor:100, split:{mode:'equal', aMinor:50, bMinor:50}});
  eq(e.payer, 'joint');
  const t = T.normalizeRecord({id:'t', kind:'transfer', payer:'joint', baseMinor:100, split:{mode:'custom', aMinor:100, bMinor:0}});
  eq(t.payer, 'm1');
});
test('CSV 转义逗号、引号与换行', () => {
  const csv = T.moneyCsv([exp({title:'咖啡, "大杯"\n加奶', note:'a,b'})]);
  assert.ok(csv.includes('"咖啡, ""大杯""\n加奶"'));
  assert.ok(csv.includes('"a,b"'));
});
test('CSV 付款人列输出 joint', () => {
  const csv = T.moneyCsv([exp({payer:'joint'})]);
  assert.ok(csv.includes(',joint,'));
});
test('CSV 排除已删除记录', () => {
  const csv = T.moneyCsv([exp({id:'a'}), exp({id:'b', deleted:true})]);
  eq(csv.split('\n').length, 2);
});

console.log('管家记账草稿');
const draftOpts = {members:T.DEFAULT_MEMBERS, currentId:'m1', rates:T.DEFAULT_RATES, defaultDate:'2026-12-24'};
test('JPY 草稿：金额、付款人、平分', () => {
  const r = T.draftExpenseData({title:'拉面', amount:3200, currency:'JPY', category:'food', payer:'嘉琪', split:'equal', date:'2026-12-25'}, draftOpts);
  assert.ok(r.ok);
  eq(r.values.amount, 3200);
  eq(r.values.payer, 'm1');
  eq(r.values.split, {mode:'equal', aMinor:1600, bMinor:1600});
  eq(r.values.date, '2026-12-25');
});
test('草稿按成员姓名识别付款人', () => {
  const r = T.draftExpenseData({title:'咖啡', amount:'800', currency:'JPY', payer:'旅伴'}, draftOpts);
  assert.ok(r.ok);
  eq(r.values.payer, 'm2');
});
test('HKD 草稿换算并按“对方全承担”分摊', () => {
  const r = T.draftExpenseData({title:'甜品', amount:'100.5', currency:'HKD', payer:'m2', split:'other'}, draftOpts);
  assert.ok(r.ok);
  eq(r.values.baseMinor, 1950);
  eq(r.values.split, {mode:'custom', aMinor:1950, bMinor:0});
});
test('JPY 数字 3200.0 视为整数', () => {
  const r = T.draftExpenseData({title:'门票', amount:'3200.0', currency:'JPY'}, draftOpts);
  assert.ok(r.ok);
  eq(r.values.amount, 3200);
});
test('草稿金额无效时拒绝写入', () => {
  const r = T.draftExpenseData({title:'未知', amount:'abc', currency:'JPY'}, draftOpts);
  eq(r.ok, false);
  assert.ok(r.error);
});
test('草稿识别“共同支付”付款人', () => {
  const r = T.draftExpenseData({title:'共同晚餐', amount:6000, currency:'JPY', payer:'共同支付', split:'equal'}, draftOpts);
  assert.ok(r.ok);
  eq(r.values.payer, 'joint');
  eq(r.values.split, {mode:'equal', aMinor:3000, bMinor:3000});
});
test('草稿“共同”付款人搭配 payer 分摊时默认平分', () => {
  const r = T.draftExpenseData({title:'共同车费', amount:2000, currency:'JPY', payer:'共同', split:'payer'}, draftOpts);
  assert.ok(r.ok);
  eq(r.values.payer, 'joint');
  eq(r.values.split, {mode:'equal', aMinor:1000, bMinor:1000});
});

console.log(`\n${passed} 项通过${process.exitCode ? '，有失败' : ''}`);
