// Agent tool loop for DeepSeek Chat Completions function calling.
//
// This module is deliberately plain JavaScript (no Deno APIs) so the loop can be
// unit-tested with Node without a TypeScript toolchain. The Edge Function passes
// in the network functions; tests pass in fakes.
//
// Design notes:
// - The model gets a small, fixed tool catalog. It cannot invent tools.
// - Every successful tool result gets an evidence_id. Final citations are only
//   marked verified when they point at evidence from this run.
// - Tool output is untrusted web content. Callers must keep it in a `tool`
//   message and never treat it as instructions.
// - The loop is bounded by rounds, total tool calls, per-call timeout and a
//   wall-clock deadline. A final no-tools call turns the gathered evidence into
//   the JSON answer.

export const MAX_TOOL_RESULT_CHARS = 16000;
export const MAX_SEARCH_RESULTS = 8;

export const TOOL_DEFS = [
  {
    type: 'function',
    function: {
      name: 'search_web',
      description:
        'Search the live web for current travel facts: train/bus/flight schedules, fares, ' +
        'seat availability, opening hours, service disruptions, weather warnings and official ' +
        'operator notices. Returns results with an evidence_id. Prefer official operator domains ' +
        'with site: (e.g. site:jreast.co.jp, site:fujikyuko.com, site:highwaybus.com). ' +
        'Do not use for general knowledge you already know.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description:
              'Search query (Japanese, English or Chinese), 1-128 characters. ' +
              'Use site: and date words to narrow official results.'
          },
          count: {
            type: 'integer',
            minimum: 1,
            maximum: MAX_SEARCH_RESULTS,
            description: 'Number of results, default 5.'
          },
          need_content: {
            type: 'boolean',
            description:
              'Return page content for the top results. Slower and larger; use only when the ' +
              'snippet/summary is not enough.'
          }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'fetch_source',
      description:
        'Fetch one public HTTP(S) page and return its Markdown content. Use after search_web ' +
        'to read an official timetable, fare page, service notice or booking page. ' +
        'Only public http/https URLs; no credentials, localhost or private addresses.',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Public http(s) URL, at most 8192 characters.'
          }
        },
        required: ['url']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description:
        'Get the daily weather forecast for Otaru, Sapporo, Kawaguchiko or Tokyo on a trip date. ' +
        'Use it before suggesting outdoor plans or saying a day will be cold/rainy. ' +
        'If the date is outside the forecast window the tool returns ok:false; do not invent weather.',
      parameters: {
        type: 'object',
        properties: {
          place: {
            type: 'string',
            enum: ['otaru', 'sapporo', 'kawaguchiko', 'tokyo'],
            description: 'Trip location.'
          },
          date: {
            type: 'string',
            description: 'Local date in Asia/Tokyo, YYYY-MM-DD.'
          }
        },
        required: ['place', 'date']
      }
    }
  }
];

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function short(s, n) {
  return String(s ?? '').slice(0, n);
}

function isPrivateIpv4(host) {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIpv6(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === '::' || h === '::1') return true;
  if (h.startsWith('fc') || h.startsWith('fd')) return true; // unique local
  if (h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb')) {
    return true; // link-local
  }
  if (h.startsWith('::ffff:')) return true; // mapped IPv4; reject conservatively
  return false;
}

/**
 * Reject non-public URLs before forwarding to DeepSeek Fetch (SSRF guard).
 * DeepSeek also enforces its own policy; this is the first line of defense.
 */
export function isSafePublicUrl(raw) {
  let u;
  try {
    u = new URL(String(raw));
  } catch {
    return false;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  if (u.href.length > 8192) return false;
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost')) return false;
  if (host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (host === 'metadata.google.internal') return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return !isPrivateIpv4(host);
  if (host.includes(':')) return !isPrivateIpv6(host);
  return true;
}

export function validateSearchArgs(args) {
  const a = args && typeof args === 'object' ? args : {};
  const query = String(a.query ?? '').trim();
  if (!query) return {ok: false, error: 'query 不能为空'};
  if (query.length > 128) return {ok: false, error: 'query 最多 128 个字符'};
  return {
    ok: true,
    value: {
      query,
      count: clampInt(a.count, 1, MAX_SEARCH_RESULTS, 5),
      need_content: a.need_content === true
    }
  };
}

export function validateFetchArgs(args) {
  const a = args && typeof args === 'object' ? args : {};
  const url = String(a.url ?? '').trim();
  if (!url) return {ok: false, error: 'url 不能为空'};
  if (!isSafePublicUrl(url)) return {ok: false, error: 'url 只允许公网 http/https 地址'};
  return {ok: true, value: {url}};
}

export function validateWeatherArgs(args) {
  const a = args && typeof args === 'object' ? args : {};
  const place = String(a.place ?? '').toLowerCase();
  const date = String(a.date ?? '');
  if (!['otaru', 'sapporo', 'kawaguchiko', 'tokyo'].includes(place)) {
    return {ok: false, error: 'place 只支持 otaru / sapporo / kawaguchiko / tokyo'};
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return {ok: false, error: 'date 必须是 YYYY-MM-DD'};
  }
  return {ok: true, value: {place, date}};
}

function newEvidenceId(seq) {
  return 'ev_' + seq.toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

/**
 * Create the tool executor and its evidence store.
 *
 * deps:
 *   searchWeb(query, {count, needContent}) -> {results:[{title,url,snippet,summary,content,site_name,date,authority}]}
 *   fetchSource(url) -> {title, content}
 *   getWeather(place, date) -> {ok, place, date, url, data}
 *   now() -> Date
 */
export function createToolExecutor(deps) {
  const searchWeb = deps.searchWeb;
  const fetchSource = deps.fetchSource;
  const getWeather = deps.getWeather;
  const now = deps.now || (() => new Date());
  const evidence = new Map();
  let seq = 0;

  function addEvidence(rec) {
    const id = newEvidenceId(++seq);
    const e = {
      evidence_id: id,
      observed_at: now().toISOString(),
      ...rec
    };
    evidence.set(id, e);
    return e;
  }

  async function execute(name, rawArgs) {
    if (name === 'search_web') {
      const v = validateSearchArgs(rawArgs);
      if (!v.ok) return {ok: false, error: v.error};
      let res;
      try {
        res = await searchWeb(v.value.query, {
          count: v.value.count,
          needContent: v.value.need_content
        });
      } catch (e) {
        return {ok: false, error: short(e?.message || e, 300) || 'search_failed'};
      }
      const rawResults = Array.isArray(res?.results) ? res.results : [];
      const results = rawResults.slice(0, v.value.count).map((r, i) => {
        const e = addEvidence({
          kind: 'search',
          title: short(r?.title, 200),
          url: short(r?.url, 8192),
          source: 'deepseek_search',
          site_name: short(r?.site_name, 120),
          date: r?.date ? short(r.date, 40) : null,
          authority: Number.isFinite(Number(r?.authority)) ? Number(r.authority) : null,
          excerpt: short(r?.summary || r?.snippet, 600)
        });
        const out = {
          evidence_id: e.evidence_id,
          title: e.title,
          url: e.url,
          site_name: e.site_name,
          date: e.date,
          authority: e.authority,
          summary: short(r?.summary, 900),
          snippet: short(r?.snippet, 300)
        };
        if (v.value.need_content && i < 3) out.content = short(r?.content, 2500);
        return out;
      });
      return {
        ok: true,
        query: v.value.query,
        observed_at: now().toISOString(),
        results
      };
    }

    if (name === 'fetch_source') {
      const v = validateFetchArgs(rawArgs);
      if (!v.ok) return {ok: false, error: v.error};
      let page;
      try {
        page = await fetchSource(v.value.url);
      } catch (e) {
        return {ok: false, error: short(e?.message || e, 300) || 'fetch_failed'};
      }
      const e = addEvidence({
        kind: 'fetch',
        title: short(page?.title, 200),
        url: v.value.url,
        source: 'deepseek_fetch',
        excerpt: short(page?.content, 600)
      });
      return {
        ok: true,
        evidence_id: e.evidence_id,
        title: e.title,
        url: e.url,
        observed_at: e.observed_at,
        content: short(page?.content, 12000)
      };
    }

    if (name === 'get_weather') {
      const v = validateWeatherArgs(rawArgs);
      if (!v.ok) return {ok: false, error: v.error};
      let w;
      try {
        w = await getWeather(v.value.place, v.value.date);
      } catch (e) {
        return {ok: false, error: short(e?.message || e, 300) || 'weather_failed'};
      }
      if (!w || w.ok === false) {
        return {ok: false, error: short(w?.error, 120) || 'weather_unavailable'};
      }
      const e = addEvidence({
        kind: 'weather',
        title: `${v.value.place} ${v.value.date} 天气`,
        url: short(w.url, 8192),
        source: 'open_meteo',
        excerpt: short(JSON.stringify(w.data || {}), 600)
      });
      return {
        ok: true,
        evidence_id: e.evidence_id,
        place: v.value.place,
        date: v.value.date,
        url: e.url,
        data: w.data || null,
        observed_at: e.observed_at
      };
    }

    return {ok: false, error: `未知工具 ${name || '（空）'}`};
  }

  return {execute, evidence};
}

/**
 * Run the DeepSeek function-calling loop.
 *
 * callModel(messages, opts) must return the assistant message object:
 *   {role:'assistant', content: string|null, tool_calls?: [{id, type, function:{name, arguments}}]}
 * It may throw on HTTP/timeout errors.
 */
function looksLikeJsonObject(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const v = JSON.parse(s);
    return !!v && typeof v === 'object' && !Array.isArray(v);
  } catch {}
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try {
      const v = JSON.parse(s.slice(a, b + 1));
      return !!v && typeof v === 'object' && !Array.isArray(v);
    } catch {}
  }
  return false;
}

export async function runToolLoop({
  messages,
  callModel,
  executeTool,
  maxRounds = 4,
  maxToolCalls = 12,
  perCallTimeoutMs = 30000,
  deadline = Date.now() + 90000
}) {
  const trace = [];
  let rounds = 0;
  let toolCalls = 0;
  let last = null;
  let stopped = 'answer';
  let forcedFinal = false;

  while (rounds < maxRounds) {
    if (Date.now() >= deadline) {
      stopped = 'deadline';
      break;
    }
    rounds++;
    const remaining = Math.max(1000, deadline - Date.now());
    const timeoutMs = Math.min(perCallTimeoutMs, remaining);
    last = await callModel(messages, {tools: TOOL_DEFS, timeoutMs});

    const calls = Array.isArray(last?.tool_calls) ? last.tool_calls : [];
    if (!calls.length) {
      stopped = 'answer';
      break;
    }

    messages.push({
      role: 'assistant',
      content: last.content ?? null,
      // DeepSeek thinking mode requires reasoning_content to be passed back
      // on every subsequent request that carries tools, or the API returns 400.
      ...(last.reasoning_content ? {reasoning_content: last.reasoning_content} : {}),
      tool_calls: calls
    });

    for (const call of calls) {
      const name = call?.function?.name || '';
      const started = Date.now();
      let result;
      if (toolCalls >= maxToolCalls) {
        result = {ok: false, error: '工具调用次数已用完'};
        stopped = 'max_tool_calls';
      } else {
        toolCalls++;
        let args;
        try {
          const rawArgs = call?.function?.arguments;
          args = typeof rawArgs === 'string'
            ? JSON.parse(rawArgs || '{}')
            : (rawArgs && typeof rawArgs === 'object' ? rawArgs : {});
        } catch {
          result = {ok: false, error: '工具参数不是合法 JSON'};
        }
        if (!result) {
          try {
            result = await executeTool(name, args);
          } catch (e) {
            result = {ok: false, error: short(e?.message || e, 300) || 'tool_failed'};
          }
        }
      }
      const ids = result?.evidence_id
        ? [result.evidence_id]
        : Array.isArray(result?.results)
          ? result.results.map(r => r?.evidence_id).filter(Boolean).slice(0, 8)
          : [];
      trace.push({
        name: name || 'unknown',
        ok: result?.ok === true,
        ms: Date.now() - started,
        evidence_ids: ids,
        ...(result?.ok === true ? {} : {error: short(result?.error, 120)})
      });
      const payload = JSON.stringify(result);
      messages.push({
        role: 'tool',
        tool_call_id: call?.id || '',
        content: payload.length > MAX_TOOL_RESULT_CHARS
          ? payload.slice(0, MAX_TOOL_RESULT_CHARS) + '…[truncated]'
          : payload
      });
    }
    if (rounds >= maxRounds) stopped = 'max_rounds';
  }

  // If the last assistant message still asks for tools, force a final answer
  // without tools. This is what turns evidence into the JSON response.
  if (last && Array.isArray(last.tool_calls) && last.tool_calls.length) {
    const remaining = Math.max(5000, deadline - Date.now() + 15000);
    last = await callModel(messages, {
      tools: null,
      json: true,
      timeoutMs: Math.min(30000, remaining),
      final: true
    });
    rounds++;
    forcedFinal = true;
  }

  // With tools enabled the model may answer directly in plain prose. The
  // client expects the structured v3 JSON, so spend one extra no-tools call
  // only when the final content is not already a JSON object.
  if (!forcedFinal && !(Array.isArray(last?.tool_calls) && last.tool_calls.length)
      && !looksLikeJsonObject(last?.content)) {
    const remaining = Math.max(5000, deadline - Date.now() + 15000);
    last = await callModel(messages, {
      tools: null,
      json: true,
      timeoutMs: Math.min(30000, remaining),
      final: true
    });
    rounds++;
    if (stopped === 'answer') stopped = 'json_final';
  }

  return {message: last, messages, trace, rounds, tool_calls: toolCalls, stopped};
}

/** Compact evidence list for the API response / UI. */
export function evidenceList(store, limit = 20) {
  if (!store) return [];
  return [...store.values()].slice(-limit).map(e => ({
    evidence_id: e.evidence_id,
    kind: e.kind,
    title: e.title,
    url: e.url,
    source: e.source,
    observed_at: e.observed_at,
    excerpt: short(e.excerpt, 400)
  }));
}

function evidenceIndex(store) {
  const byId = new Map();
  const byUrl = new Map();
  if (!store) return {byId, byUrl};
  for (const e of store.values()) {
    byId.set(e.evidence_id, e);
    if (e.url) byUrl.set(e.url, e);
  }
  return {byId, byUrl};
}

/**
 * Mark citations verified only when they match evidence from this run.
 * The model may not substitute a different URL for an evidence_id.
 */
export function verifyCitations(citations, store) {
  const {byId, byUrl} = evidenceIndex(store);
  return (Array.isArray(citations) ? citations : []).map(c => {
    const o = c && typeof c === 'object' ? c : {};
    const id = String(o.evidence_id || '');
    const hit = (id && byId.get(id)) || (o.url && byUrl.get(o.url)) || null;
    if (hit) {
      return {
        ...o,
        evidence_id: hit.evidence_id,
        title: o.title || hit.title,
        url: hit.url,
        observed_at: o.observed_at || hit.observed_at,
        verified: true,
        note: '本次联网工具返回'
      };
    }
    return {
      ...o,
      verified: false,
      note: '模型提供，本次未联网核实'
    };
  });
}

/**
 * Ground a validated proposal:
 * - proposal.evidence is verified against this run's evidence;
 * - transport marked verified without any verified evidence is downgraded.
 *
 * This is a safety net, not a timetable validator. It prevents the most
 * misleading case: "verified" schedules that came from model memory.
 */
export function groundProposal(proposal, store) {
  if (!proposal || typeof proposal !== 'object') {
    return {proposal, warnings: []};
  }
  const {byId, byUrl} = evidenceIndex(store);
  const warnings = [];
  const evidence = (Array.isArray(proposal.evidence) ? proposal.evidence : []).map(e => {
    const o = e && typeof e === 'object' ? e : {};
    const id = String(o.evidence_id || '');
    const hit = (id && byId.get(id)) || (o.url && byUrl.get(o.url)) || null;
    if (hit) {
      return {
        ...o,
        evidence_id: hit.evidence_id,
        title: o.title || hit.title,
        url: hit.url,
        observed_at: o.observed_at || hit.observed_at,
        verified: true
      };
    }
    return {...o, verified: false, note: '提案引用的来源不在本次工具结果中'};
  });
  const hasVerified = evidence.some(e => e.verified);

  const ops = (Array.isArray(proposal.ops) ? proposal.ops : []).map(op => {
    if (!op || typeof op !== 'object') return op;
    const tr = op.transport || (op.item && op.item.transport);
    if (!tr || tr.confidence !== 'verified' || hasVerified) return op;
    const from = tr.from || '';
    const to = tr.to || '';
    warnings.push(
      `交通「${from}${from && to ? ' → ' : ''}${to}」标为已核实，但本次没有对应的联网证据，已降为待核实`
    );
    const next = {...tr, confidence: 'estimated'};
    return op.transport ? {...op, transport: next} : {...op, item: {...op.item, transport: next}};
  });

  return {proposal: {...proposal, ops, evidence}, warnings};
}

/** Short human-readable trace for the UI. */
export function describeTrace(trace) {
  const list = Array.isArray(trace) ? trace : [];
  if (!list.length) return '';
  const ok = list.filter(t => t.ok).length;
  const names = [...new Set(list.map(t => t.name))].join(' / ');
  return `联网工具 ${ok}/${list.length} 次成功${names ? '（' + names + '）' : ''}`;
}

// ---------------------------------------------------------------------------
// Official query pages
// ---------------------------------------------------------------------------
// The model is told never to invent URLs. When tools are off, fail, or return
// nothing, the Edge Function still attaches a small deterministic set of
// official pages so the UI can always offer a blue, clickable fallback.
// These are pages to check, not live results; the UI labels them accordingly.
const OFFICIAL_LINKS = [
  {
    id: 'jreast',
    title: 'JR 东日本（时刻表 / 运休）',
    url: 'https://www.jreast.co.jp/',
    note: '关东 JR 路线、特急、NEX 与运行信息',
    keywords: ['jr东日本', 'jreast', '东京', '新宿', '上野', '品川', '涩谷', '山手线', 'nex', '成田特快', 'tokyo', 'shinjuku']
  },
  {
    id: 'jrhokkaido',
    title: 'JR 北海道（时刻表 / 运休）',
    url: 'https://www.jrhokkaido.co.jp/',
    note: '新千岁机场、小樽、札幌间列车与冬季运行信息',
    keywords: ['jr北海道', 'jrhokkaido', '北海道', '札幌', '小樽', '新千岁', 'sapporo', 'otaru', 'cts']
  },
  {
    id: 'fujikyu',
    title: '富士急行巴士（河口湖 / 富士山）',
    url: 'https://bus.fujikyu.co.jp/',
    note: '羽田 / 新宿 / 河口湖高速巴士与当地巴士时刻、预约',
    keywords: ['富士急', 'fujikyu', '河口湖', '富士山', 'kawaguchiko', 'fuji', '山中湖', '下吉田']
  },
  {
    id: 'haneda',
    title: '羽田机场（航班 / 交通）',
    url: 'https://tokyo-haneda.com/',
    note: '航班动态、航站楼与机场交通',
    keywords: ['羽田', 'haneda', 'hnd']
  },
  {
    id: 'narita',
    title: '成田机场（航班 / 交通）',
    url: 'https://www.narita-airport.jp/',
    note: '航班动态、航站楼与机场交通',
    keywords: ['成田', 'narita', 'nrt']
  },
  {
    id: 'newchitose',
    title: '新千岁机场（航班 / 交通）',
    url: 'https://www.new-chitose-airport.jp/',
    note: '北海道门户机场的航班与 JR / 巴士接驳',
    keywords: ['新千岁机场', 'new chitose', 'newchitose', 'cts']
  },
  {
    id: 'jal',
    title: '日本航空 JAL（航班状态）',
    url: 'https://www.jal.co.jp/',
    note: '航班动态、延误与改签入口',
    keywords: ['jal', '日本航空', '日航', 'jl502', 'jl']
  },
  {
    id: 'ana',
    title: '全日空 ANA（航班状态）',
    url: 'https://www.ana.co.jp/',
    note: '航班动态、延误与改签入口',
    keywords: ['ana', '全日空', 'nh']
  },
  {
    id: 'jma',
    title: '日本气象厅（天气 / 警报）',
    url: 'https://www.jma.go.jp/bosai/forecast/',
    note: '官方天气预报表、降雪与气象警报',
    keywords: ['天气', '气温', '下雪', '降雪', '台风', '大雨', '气象', 'weather', 'snow']
  },
  {
    id: 'disney',
    title: '东京迪士尼度假区（运营时间）',
    url: 'https://www.tokyodisneyresort.jp/',
    note: '开园时间、演出与票务官方入口',
    keywords: ['迪士尼', 'disney', '舞滨', '舞浜', 'disneyland', 'disneysea']
  },
  {
    id: 'jnto',
    title: '日本国家旅游局 JNTO',
    url: 'https://www.jnto.go.jp/',
    note: '官方旅行信息与地区指南',
    keywords: ['日本旅行', '旅游', '景点', 'jnto']
  }
];

const GENERIC_OFFICIAL_IDS = ['jreast', 'jma'];

/**
 * Pick relevant official query pages from free text.
 * Returns [{title,url,note,source:'official'}]. These links are not evidence
 * and must not be presented as live query results.
 */
export function officialLinksFor(text, options = {}) {
  const limit = Math.max(1, Math.min(6, Number(options.limit) || 4));
  const haystack = String(text || '').toLowerCase();
  const exclude = new Set((Array.isArray(options.exclude) ? options.exclude : [])
    .map(u => String(u || '').toLowerCase().replace(/\/+$/, '')));
  const scored = OFFICIAL_LINKS
    .map(link => ({
      link,
      score: link.keywords.reduce((n, kw) => n + (haystack.includes(kw.toLowerCase()) ? 1 : 0), 0)
    }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked = [];
  const add = link => {
    if (!link || picked.length >= limit) return;
    const key = link.url.toLowerCase().replace(/\/+$/, '');
    if (exclude.has(key) || picked.some(x => x.url === link.url)) return;
    picked.push({ title: link.title, url: link.url, note: link.note, source: 'official' });
  };
  for (const { link } of scored) add(link);
  if (!picked.length) {
    for (const id of GENERIC_OFFICIAL_IDS) add(OFFICIAL_LINKS.find(x => x.id === id));
  }
  return picked;
}
