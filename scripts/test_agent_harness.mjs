// 工具循环单测（无需 Deno / 浏览器 / 网络）。
// 用法：node scripts/test_agent_harness.mjs
import assert from 'node:assert/strict';
import {
  TOOL_DEFS,
  createToolExecutor,
  describeTrace,
  evidenceList,
  groundProposal,
  isSafePublicUrl,
  officialLinksFor,
  runToolLoop,
  validateFetchArgs,
  validateSearchArgs,
  validateWeatherArgs,
  verifyCitations
} from '../supabase/functions/agent/harness.mjs';

let pass = 0;
let fail = 0;
async function check(name, fn) {
  try {
    await fn();
    pass++;
    console.log('  ok  ' + name);
  } catch (e) {
    fail++;
    console.log('  FAIL ' + name + ' — ' + (e && e.message ? e.message : e));
  }
}

function fakeDeps(overrides = {}) {
  return {
    searchWeb: async (_query, opts) => ({
      results: [
        {
          title: 'JR East timetable',
          url: 'https://www.jreast.co.jp/timetable/',
          snippet: 'official',
          summary: 'Official timetable summary',
          content: 'x'.repeat(5000),
          site_name: 'JR East',
          date: '2026-12-01T00:00:00Z',
          authority: 4
        },
        {
          title: 'Fujikyuko bus',
          url: 'https://www.fujikyuko.com/',
          snippet: 'bus',
          summary: 'Bus summary',
          content: 'y'.repeat(5000),
          site_name: 'Fujikyuko',
          date: null,
          authority: 3
        }
      ].slice(0, opts.count)
    }),
    fetchSource: async url => ({
      title: 'Official page',
      content: '# Timetable\n\n' + 'z'.repeat(20000) + '\n' + url
    }),
    getWeather: async (place, date) => ({
      ok: true,
      url: 'https://api.open-meteo.com/v1/forecast?test=1',
      data: {weather_code: 1, temperature_2m_max: 8, temperature_2m_min: 2, precipitation_probability_max: 20}
    }),
    now: () => new Date('2026-12-10T00:00:00Z'),
    ...overrides
  };
}

function fakeCallModel(responses) {
  const calls = [];
  return {
    calls,
    async call(messages, opts) {
      calls.push({messages: messages.map(m => ({...m})), opts});
      const next = responses.shift();
      if (!next) throw new Error('no fake response left');
      return typeof next === 'function' ? next(messages, opts) : next;
    }
  };
}

console.log('工具循环单测');

await check('工具定义是 OpenAI / DeepSeek 兼容的 function schema', () => {
  assert.equal(TOOL_DEFS.length, 3);
  for (const t of TOOL_DEFS) {
    assert.equal(t.type, 'function');
    assert.ok(t.function.name);
    assert.equal(t.function.parameters.type, 'object');
  }
});

await check('SSRF：拒绝 localhost / 私网 / 带凭据 URL', () => {
  for (const url of [
    'http://localhost/',
    'http://127.0.0.1/',
    'http://10.0.0.1/',
    'http://172.20.1.1/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://user:pass@example.com/',
    'ftp://example.com/file'
  ]) {
    assert.equal(isSafePublicUrl(url), false, url);
  }
});

await check('SSRF：允许官方公网页面', () => {
  for (const url of [
    'https://www.jreast.co.jp/',
    'https://www.fujikyuko.com/',
    'https://api.open-meteo.com/v1/forecast'
  ]) {
    assert.equal(isSafePublicUrl(url), true, url);
  }
});

await check('search 参数：空查询拒绝、count 夹到 1-8', () => {
  assert.equal(validateSearchArgs({query: '  '}).ok, false);
  const v = validateSearchArgs({query: '羽田 河口湖', count: 99});
  assert.equal(v.ok, true);
  assert.equal(v.value.count, 8);
});

await check('fetch 参数：私网 URL 拒绝', () => {
  assert.equal(validateFetchArgs({url: 'http://192.168.0.2/'}).ok, false);
  assert.equal(validateFetchArgs({url: 'https://www.jreast.co.jp/'}).ok, true);
});

await check('weather 参数：地点与日期校验', () => {
  assert.equal(validateWeatherArgs({place: 'kyoto', date: '2026-12-24'}).ok, false);
  assert.equal(validateWeatherArgs({place: 'tokyo', date: '2026/12/24'}).ok, false);
  assert.equal(validateWeatherArgs({place: 'tokyo', date: '2026-12-24'}).ok, true);
  assert.equal(validateWeatherArgs({place: 'sapporo', date: '2026-12-25'}).ok, true);
});

await check('search_web 执行后产生 evidence_id，并截断 need_content', async () => {
  const ex = createToolExecutor(fakeDeps());
  const r = await ex.execute('search_web', {query: '羽田 河口湖 巴士', count: 2, need_content: true});
  assert.equal(r.ok, true);
  assert.equal(r.results.length, 2);
  assert.ok(r.results[0].evidence_id.startsWith('ev_'));
  assert.ok(r.results[0].content.length <= 2500);
  assert.equal(ex.evidence.size, 2);
  const list = evidenceList(ex.evidence);
  assert.equal(list.length, 2);
  assert.equal(list[0].source, 'deepseek_search');
});

await check('fetch_source 执行后产生 evidence_id，内容截断到 12000', async () => {
  const ex = createToolExecutor(fakeDeps());
  const r = await ex.execute('fetch_source', {url: 'https://www.jreast.co.jp/timetable/'});
  assert.equal(r.ok, true);
  assert.ok(r.evidence_id.startsWith('ev_'));
  assert.equal(r.content.length, 12000);
  assert.equal(ex.evidence.size, 1);
});

await check('get_weather 执行后产生 evidence_id', async () => {
  const ex = createToolExecutor(fakeDeps());
  const r = await ex.execute('get_weather', {place: 'kawaguchiko', date: '2026-12-26'});
  assert.equal(r.ok, true);
  assert.ok(r.evidence_id.startsWith('ev_'));
  assert.equal(ex.evidence.size, 1);
});

await check('未知工具返回错误而不是抛异常', async () => {
  const ex = createToolExecutor(fakeDeps());
  const r = await ex.execute('delete_everything', {});
  assert.equal(r.ok, false);
  assert.match(r.error, /未知工具/);
});

await check('工具失败被转换成 ok:false', async () => {
  const ex = createToolExecutor(fakeDeps({
    searchWeb: async () => { throw new Error('search 429'); }
  }));
  const r = await ex.execute('search_web', {query: 'test'});
  assert.equal(r.ok, false);
  assert.match(r.error, /429/);
});

await check('tool loop：搜索 → 抓取 → 最终 JSON，消息配对正确', async () => {
  const model = fakeCallModel([
    {role: 'assistant', content: null, tool_calls: [
      {id: 'call_1', type: 'function', function: {name: 'search_web', arguments: '{"query":"羽田 河口湖"}'}}
    ]},
    {role: 'assistant', content: null, tool_calls: [
      {id: 'call_2', type: 'function', function: {name: 'fetch_source', arguments: '{"url":"https://www.fujikyuko.com/"}'}}
    ]},
    {role: 'assistant', content: '{"mode":"ask","reply_markdown":"ok"}', tool_calls: []}
  ]);
  const executed = [];
  const result = await runToolLoop({
    messages: [{role: 'system', content: 'sys'}, {role: 'user', content: 'q'}],
    callModel: model.call,
    executeTool: async (name, args) => {
      executed.push({name, args});
      return name === 'search_web'
        ? {ok: true, results: [{evidence_id: 'ev_1', title: 'A', url: 'https://a'}]}
        : {ok: true, evidence_id: 'ev_2', title: 'B', url: args.url, content: 'c'};
    },
    maxRounds: 4,
    maxToolCalls: 12
  });
  assert.equal(result.rounds, 3);
  assert.equal(result.tool_calls, 2);
  assert.equal(executed.length, 2);
  assert.equal(result.trace.length, 2);
  assert.equal(result.trace[0].name, 'search_web');
  assert.equal(result.trace[1].name, 'fetch_source');
  assert.equal(result.message.content, '{"mode":"ask","reply_markdown":"ok"}');
  const roles = model.calls[0].messages.map(m => m.role).join(',');
  assert.equal(roles, 'system,user');
});

await check('tool loop：单轮多个调用按顺序执行并各自回填 tool_call_id', async () => {
  const model = fakeCallModel([
    {role: 'assistant', content: null, tool_calls: [
      {id: 'a', type: 'function', function: {name: 'search_web', arguments: '{"query":"one"}'}},
      {id: 'b', type: 'function', function: {name: 'search_web', arguments: '{"query":"two"}'}}
    ]},
    {role: 'assistant', content: '{"mode":"ask"}', tool_calls: []}
  ]);
  let seenMessages = null;
  const result = await runToolLoop({
    messages: [{role: 'user', content: 'q'}],
    callModel: async (msgs, opts) => { seenMessages = msgs.map(m => ({...m})); return model.call(msgs, opts); },
    executeTool: async () => ({ok: true, results: []})
  });
  assert.equal(result.tool_calls, 2);
  const toolMsgs = seenMessages.filter(m => m.role === 'tool');
  assert.equal(toolMsgs.length, 2);
  assert.equal(toolMsgs[0].tool_call_id, 'a');
  assert.equal(toolMsgs[1].tool_call_id, 'b');
});

await check('tool loop：超过总调用上限后返回错误但不崩溃', async () => {
  const model = fakeCallModel([
    {role: 'assistant', content: null, tool_calls: [
      {id: 'a', type: 'function', function: {name: 'search_web', arguments: '{"query":"one"}'}},
      {id: 'b', type: 'function', function: {name: 'search_web', arguments: '{"query":"two"}'}},
      {id: 'c', type: 'function', function: {name: 'search_web', arguments: '{"query":"three"}'}}
    ]},
    {role: 'assistant', content: '{"mode":"ask"}', tool_calls: []}
  ]);
  const result = await runToolLoop({
    messages: [{role: 'user', content: 'q'}],
    callModel: model.call,
    executeTool: async () => ({ok: true, results: []}),
    maxToolCalls: 2
  });
  assert.equal(result.tool_calls, 2);
  assert.equal(result.trace.length, 3);
  assert.equal(result.trace[2].ok, false);
});

await check('tool loop：达到轮数上限后强制一次无工具 JSON 回答', async () => {
  const model = fakeCallModel([
    {role: 'assistant', content: null, tool_calls: [
      {id: 'a', type: 'function', function: {name: 'search_web', arguments: '{"query":"one"}'}}
    ]},
    {role: 'assistant', content: '{"mode":"ask"}', tool_calls: []}
  ]);
  const result = await runToolLoop({
    messages: [{role: 'user', content: 'q'}],
    callModel: model.call,
    executeTool: async () => ({ok: true, results: []}),
    maxRounds: 1
  });
  assert.equal(result.stopped, 'max_rounds');
  assert.equal(model.calls.length, 2);
  assert.equal(model.calls[1].opts.tools, null);
  assert.equal(model.calls[1].opts.json, true);
  assert.equal(model.calls[1].opts.final, true);
});

await check('tool loop：直接纯文本回答会补一次无工具 JSON 收尾', async () => {
  const model = fakeCallModel([
    {role: 'assistant', content: '这是一段普通 Markdown 回答', tool_calls: []},
    {role: 'assistant', content: '{"mode":"ask","reply_markdown":"ok"}', tool_calls: []}
  ]);
  const result = await runToolLoop({
    messages: [{role: 'user', content: 'q'}],
    callModel: model.call,
    executeTool: async () => ({ok: true})
  });
  assert.equal(result.rounds, 2);
  assert.equal(result.stopped, 'json_final');
  assert.equal(result.message.content, '{"mode":"ask","reply_markdown":"ok"}');
  assert.equal(model.calls[1].opts.tools, null);
  assert.equal(model.calls[1].opts.json, true);
});

await check('tool loop：思考模式的 reasoning_content 会回传', async () => {
  const model = fakeCallModel([
    {role: 'assistant', content: null, reasoning_content: '先查官方时刻', tool_calls: [
      {id: 'a', type: 'function', function: {name: 'search_web', arguments: '{"query":"x"}'}}
    ]},
    {role: 'assistant', content: '{"mode":"ask"}', tool_calls: []}
  ]);
  let seen = null;
  await runToolLoop({
    messages: [{role: 'user', content: 'q'}],
    callModel: async (msgs, opts) => { seen = msgs.map(m => ({...m})); return model.call(msgs, opts); },
    executeTool: async () => ({ok: true})
  });
  const assistant = seen.find(m => m.role === 'assistant' && m.tool_calls?.length);
  assert.equal(assistant.reasoning_content, '先查官方时刻');
});

await check('tool loop：非法参数 JSON 不中断循环', async () => {
  const model = fakeCallModel([
    {role: 'assistant', content: null, tool_calls: [
      {id: 'a', type: 'function', function: {name: 'search_web', arguments: '{bad json'}}
    ]},
    {role: 'assistant', content: '{"mode":"ask"}', tool_calls: []}
  ]);
  const result = await runToolLoop({
    messages: [{role: 'user', content: 'q'}],
    callModel: model.call,
    executeTool: async () => ({ok: true, results: []})
  });
  assert.equal(result.trace[0].ok, false);
  assert.match(result.trace[0].error, /JSON/);
});

await check('citations：只有本次 evidence_id / URL 才算 verified', () => {
  const store = new Map([
    ['ev_1', {evidence_id: 'ev_1', title: 'Official', url: 'https://official.example/', observed_at: '2026-12-10T00:00:00Z'}]
  ]);
  const out = verifyCitations([
    {evidence_id: 'ev_1', title: 'model title', url: 'https://fake.example/'},
    {title: 'memory only', url: 'https://memory.example/'}
  ], store);
  assert.equal(out[0].verified, true);
  assert.equal(out[0].url, 'https://official.example/');
  assert.equal(out[1].verified, false);
});

await check('proposal：verified 交通没有本次证据时降级并警告', () => {
  const proposal = {
    ops: [{op: 'update_transport', date: '2026-12-26', id: 'act_x', transport: {
      mode: 'bus', from: '羽田', to: '河口湖', depart: '12:30', confidence: 'verified'
    }}],
    evidence: []
  };
  const out = groundProposal(proposal, new Map());
  assert.equal(out.proposal.ops[0].transport.confidence, 'estimated');
  assert.equal(out.warnings.length, 1);
});

await check('proposal：有本次证据时保留 verified', () => {
  const store = new Map([
    ['ev_1', {evidence_id: 'ev_1', title: 'Official', url: 'https://official.example/', observed_at: '2026-12-10T00:00:00Z'}]
  ]);
  const proposal = {
    ops: [{op: 'update_transport', date: '2026-12-26', id: 'act_x', transport: {
      mode: 'bus', from: '羽田', to: '河口湖', depart: '12:30', confidence: 'verified'
    }}],
    evidence: [{evidence_id: 'ev_1', title: 'Official', url: 'https://official.example/'}]
  };
  const out = groundProposal(proposal, store);
  assert.equal(out.proposal.ops[0].transport.confidence, 'verified');
  assert.equal(out.proposal.evidence[0].verified, true);
  assert.equal(out.warnings.length, 0);
});

await check('officialLinksFor：羽田 → 河口湖给出富士急与羽田官网', () => {
  const links = officialLinksFor('12/26 从羽田机场到河口湖，12:30 巴士售空怎么走？');
  const urls = links.map(l => l.url);
  assert.ok(urls.includes('https://bus.fujikyu.co.jp/'));
  assert.ok(urls.includes('https://tokyo-haneda.com/'));
  assert.ok(links.every(l => l.source === 'official' && /^https:\/\//.test(l.url)));
});

await check('officialLinksFor：北海道问题给 JR 北海道', () => {
  const urls = officialLinksFor('12/26 清晨从小樽到新千岁机场坐 JR 来得及吗').map(l => l.url);
  assert.ok(urls.includes('https://www.jrhokkaido.co.jp/'));
});

await check('officialLinksFor：无关键词时给通用官方入口，且能排除已引用 URL', () => {
  const generic = officialLinksFor('帮我看看这个安排合不合理');
  assert.ok(generic.length >= 1);
  assert.ok(generic.every(l => l.source === 'official'));
  const filtered = officialLinksFor('羽田到河口湖', {
    exclude: ['https://bus.fujikyu.co.jp/', 'https://tokyo-haneda.com/']
  });
  assert.ok(!filtered.some(l => l.url === 'https://bus.fujikyu.co.jp/'));
  assert.ok(!filtered.some(l => l.url === 'https://tokyo-haneda.com/'));
});

await check('officialLinksFor：limit 生效且不重复', () => {
  const links = officialLinksFor('羽田 成田 河口湖 札幌 迪士尼 天气', {limit: 3});
  assert.equal(links.length, 3);
  assert.equal(new Set(links.map(l => l.url)).size, 3);
});

await check('describeTrace 生成简短说明', () => {
  const s = describeTrace([{name: 'search_web', ok: true}, {name: 'fetch_source', ok: false}]);
  assert.match(s, /1\/2/);
  assert.match(s, /search_web/);
});

console.log('\n结果：' + pass + ' / ' + (pass + fail) + ' 通过');
if (fail) process.exitCode = 1;
