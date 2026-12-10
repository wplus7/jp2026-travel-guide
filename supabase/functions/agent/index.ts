// JP2026 行程管家 · Supabase Edge Function
//
// 作用：替网页保管 DeepSeek API Key，校验房间码与每日配额，把
// 行程上下文 + 记忆发给 DeepSeek，返回 { reply, patch }。
//
// 部署（个人设备，工作电脑不要操作）：
//   supabase functions deploy agent --no-verify-jwt
//   supabase secrets set DEEPSEEK_API_KEY=sk-...
// 可选：
//   supabase secrets set DEEPSEEK_MODEL=deepseek-chat
//   supabase secrets set AGENT_DAILY_LIMIT=60
//   supabase secrets set ALLOW_ORIGIN=https://你的站点.netlify.app
//
// 注意：本函数依赖 schema.sql 里的 trip_rooms / agent_runs 表。
// service_role key 只存在于 Supabase 运行时环境，绝不返回给客户端。

const CORS = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOW_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400'
};

const SB_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');

// Supabase 新项目可能只注入 sb_secret_...（非 JWT）。优先读
// SUPABASE_SECRET_KEYS（JSON），再回退单值 SUPABASE_SECRET_KEY 和旧的
// SUPABASE_SERVICE_ROLE_KEY。日志只打印前缀与类型，不打印 key 本体。
function pickServiceKey(): string {
  // 自定义 secret 优先级最高：某些项目不自动注入可用的 secret key，
  // 可在 Dashboard → Edge Functions → Secrets 手动设 AGENT_DB_KEY。
  const custom = Deno.env.get('AGENT_DB_KEY') || '';
  if (custom) return custom;
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS') || '';
  try {
    const obj = JSON.parse(raw);
    const first = obj?.default || Object.values(obj || {})[0];
    if (typeof first === 'string' && first) return first;
  } catch { /* 旧项目没有这个 JSON，走下面的单值 / legacy key */ }
  return Deno.env.get('SUPABASE_SECRET_KEY') ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
const SERVICE = pickServiceKey();
console.log('agent key source', {
  hasCustom: !!Deno.env.get('AGENT_DB_KEY'),
  hasSecretKeysJson: !!Deno.env.get('SUPABASE_SECRET_KEYS'),
  hasSecretKey: !!Deno.env.get('SUPABASE_SECRET_KEY'),
  hasLegacy: !!Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  prefix: SERVICE.slice(0, 10),
  isLegacyJwt: SERVICE.startsWith('eyJ')
});
const DEEPSEEK_KEY = Deno.env.get('DEEPSEEK_API_KEY') || '';
const MODEL = Deno.env.get('DEEPSEEK_MODEL') || 'deepseek-chat';
const DAILY_LIMIT = Math.max(1, Number(Deno.env.get('AGENT_DAILY_LIMIT')) || 60);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {...CORS, 'Content-Type': 'application/json; charset=utf-8'}
  });
}

function svcHeaders(extra: Record<string, string> = {}) {
  // sb_secret_... 不是 JWT，只能放 apikey 头；旧 service_role JWT 同时放
  // Authorization，确保 PostgREST 以 service_role 身份执行。
  const h: Record<string, string> = {
    apikey: SERVICE,
    'Content-Type': 'application/json',
    ...extra
  };
  if (SERVICE.startsWith('eyJ')) h.Authorization = 'Bearer ' + SERVICE;
  return h;
}

const SYSTEM = `你是 Japan Trip Agent，一对情侣 2026-12-24 至 2027-01-03 日本行程的旅行管家。

你的任务：先完整阅读 context.trip_brief（全量 11 天行程、住宿、预订、用户长期说明、记忆、自动检测的交通缺口），再在 context.scope / context.target 允许的范围内提出一个可审计的行程调整方案（patch v2）。

关于上下文：
- context.trip_brief 是唯一事实来源，永远包含全量行程；context.scope/target 只限制“可以修改哪里”，不限制你阅读全量。
- trip_brief 里的「用户长期说明」优先级最高，逐条遵守；与通用建议冲突时以用户说明为准。
- context.transport_gaps 是自动检测的缺口；规划交通时优先处理，但也要自己核对 trip_brief 里的城际、机场往返、酒店接驳。
- 不要假设用户已经查过班次。没有官方来源的时间必须标 unverified；有来源写进 evidence。

硬规则：
1. 只改 context.scope / context.target 指定的范围。scope=day 只改当天；range 只改指定区间；remaining 可改从今天起的剩余行程；full 才可改全程。不要越界。
2. locked=true 的航班、入住、退房、门票、高速巴士绝对不能改；update_booking_status 只能改状态字段，不能改时间。
3. 单日最多 12 个 op，整案最多 60 个 op；优先少改，不要一次重排全部行程。
4. 只能使用 trip_brief / context.days / context.today 里出现的稳定 id（act_ 开头）和 bookings 里的 booking_id；不要编造。
5. 已完成的项（context.completed）只能改状态，不能移动或删除。
6. 不安排不可能的时间（例如 30 分钟内跨城）；跨天移动必须保留合理交通时间。
7. 事实优先：航班/列车/天气变化若没有官方来源，写进 unverified，不要假装已核实；有来源写进 evidence。
8. 涉及订单影响时填 booking_impacts；预计新增花费填 estimated_extra_cost_jpy（没有就 0）。
9. 如果信息不足（例如不知道出发地偏好、是否已有 JR Pass），patch 设为 null，先用一句话问清楚。
10. 语气简短、具体、像同行的朋友；不要输出 Markdown 表格。

交通规划要求（用户明确要求时尤其重要）：
- 对每个缺口给出可执行方案：方式（JR/新干线/地铁/巴士/飞机/步行/出租）、起点、终点、出发时间、到达时间、耗时、票价、是否需要预订、备选。
- 城际移动优先考虑 JR / 新干线 / 高速巴士；机场往返考虑 JR / 机场巴士；酒店在温泉或郊区时检查送迎。
- 时间要留缓冲：冬季北海道和富士山地区预留 20-30 分钟；跨城当天不要排紧接的固定项目。
- 用 update_transport 写入结构化 transport，而不是只写一句 transit。
- 不确定的班次时间写进 unverified，并在 note 里说明“出发前查官方时刻表”。
- 一次不要补完全部 11 天；优先补齐最近的、最影响行程的 2-4 段。

可用 op：
- insert: {op,date,after,item:{time,title,desc,icon,transit?,transport?}}
- retime: {op,date,id,time}
- replace: {op,date,id,item:{time,title,desc,icon,transport?}}
- remove: {op,date,id}
- move_activity: {op,activity_id,from_date,to_date,time?}
- update_transport: {op,date,id,transit?,time?,note?,transport?:{mode,from,to,depart,arrive,duration_min,cost_jpy,booking,booking_url,status,confidence,source,note,alternatives}}
- set_activity_status: {op,date,id,status:"done"|"skipped"|"planned"}
- update_booking_status: {op,booking_id,status:"confirmed"|"pending"|"reported_delay"|"verified_delay"|"cancelled"|"replacement_pending"|"replacement_confirmed"|"completed"|"candidate",source:"reported"|"verified"|"official"|"user",note?}

transport 字段约定：
- status: planned（计划）| confirmed（已订）| pending（待确认）
- confidence: verified（有官方来源）| estimated（估算/待核实）
- booking_url 必须是 http(s) 链接；没有就留空
- alternatives 是最多 4 条备选方案文字

只输出一个 JSON 对象：
{
  "reply": "给旅行者看的中文说明，2-4 句",
  "patch": {
    "title": "不超过 20 字的方案名",
    "summary": "一句话说明影响",
    "reason": "为什么这样调整",
    "scope": "day|range|remaining|full|item",
    "target": {"date":"YYYY-MM-DD","start_date":"YYYY-MM-DD","end_date":"YYYY-MM-DD","activity_id":"act_..."},
    "ops": [],
    "booking_impacts": [{"booking_id":"","from":"","to":"","note":""}],
    "evidence": [{"source":"official|user|provider","title":"","url":"","observed_at":""}],
    "unverified": ["没有官方来源、需要出发前再确认的事实"],
    "estimated_extra_cost_jpy": 0
  }
}
patch 可以为 null。除 JSON 外不要输出任何字符。`;

function extractJson(text: string): any {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(s); } catch {}
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try { return JSON.parse(s.slice(a, b + 1)); } catch {}
  }
  return null;
}

const ALLOWED_OPS = new Set([
  'insert', 'retime', 'replace', 'remove', 'move_activity',
  'update_transport', 'set_activity_status', 'update_booking_status'
]);
const ACTIVITY_STATUSES = new Set(['done', 'skipped', 'planned']);
const BOOKING_STATUSES = new Set([
  'confirmed', 'pending', 'reported_delay', 'verified_delay', 'cancelled',
  'replacement_pending', 'replacement_confirmed', 'completed', 'candidate'
]);
const SCOPES = new Set(['item', 'day', 'range', 'remaining', 'full']);
const MAX_OPS = 60;
const MAX_OPS_PER_DAY = 12;

function str(v: unknown, n: number): string {
  return String(v ?? '').trim().slice(0, n);
}
function isoDate(v: unknown): string {
  const s = String(v ?? '');
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function cleanItem(raw: any): any {
  const o = raw && typeof raw === 'object' ? raw : {};
  const item: any = {
    time: str(o.time, 10),
    title: str(o.title, 80),
    desc: str(o.desc, 400),
    icon: str(o.icon, 20) || 'camera'
  };
  if (o.transit) item.transit = str(o.transit, 40);
  if (o.transport) {
    const tr = cleanTransport(o.transport);
    if (tr) item.transport = tr;
  }
  return item;
}
function cleanTransport(raw: any): any {
  if (!raw || typeof raw !== 'object') return null;
  const url = str(raw.booking_url ?? raw.bookingUrl, 300);
  const t: any = {
    mode: str(raw.mode, 20),
    from: str(raw.from, 60),
    to: str(raw.to, 60),
    depart: str(raw.depart, 20),
    arrive: str(raw.arrive, 20),
    duration_min: Math.max(0, Math.min(1440, Math.round(Number(raw.duration_min ?? raw.durationMin) || 0))),
    cost_jpy: Math.max(0, Math.min(1000000, Math.round(Number(raw.cost_jpy ?? raw.costJpy) || 0))),
    booking: str(raw.booking, 80),
    booking_url: /^https?:\/\/[^\s]+$/i.test(url) ? url : '',
    status: ['planned', 'confirmed', 'pending', 'cancelled'].includes(str(raw.status, 20))
      ? str(raw.status, 20) : 'planned',
    confidence: str(raw.confidence, 20) === 'verified' ? 'verified' : 'estimated',
    source: str(raw.source, 120),
    note: str(raw.note, 200),
    alternatives: Array.isArray(raw.alternatives)
      ? raw.alternatives.slice(0, 4).map((x: any) => str(x, 80)).filter(Boolean) : []
  };
  if (!t.mode && !t.from && !t.to && !t.depart && !t.arrive && !t.note && !t.booking) return null;
  return t;
}
function cleanOp(raw: any): any {
  if (!raw || typeof raw !== 'object') return null;
  const kind = str(raw.op, 30);
  if (!ALLOWED_OPS.has(kind)) return null;
  if (kind === 'insert') {
    const date = isoDate(raw.date);
    const item = cleanItem(raw.item);
    if (!date || !item.time || !item.title) return null;
    return {op: kind, date, after: str(raw.after, 100), item};
  }
  if (kind === 'move_activity') {
    const activity_id = str(raw.activity_id || raw.id, 100);
    const from_date = isoDate(raw.from_date || raw.date);
    const to_date = isoDate(raw.to_date);
    if (!activity_id || !from_date || !to_date) return null;
    const op: any = {op: kind, activity_id, from_date, to_date};
    if (raw.time) op.time = str(raw.time, 10);
    return op;
  }
  if (kind === 'update_booking_status') {
    const booking_id = str(raw.booking_id || raw.id, 100);
    const status = str(raw.status, 30);
    if (!booking_id || !BOOKING_STATUSES.has(status)) return null;
    const source = ['reported', 'verified', 'official', 'user'].includes(str(raw.source, 20))
      ? str(raw.source, 20) : 'reported';
    const op: any = {op: kind, booking_id, status, source};
    if (raw.note) op.note = str(raw.note, 200);
    return op;
  }
  const date = isoDate(raw.date);
  const id = str(raw.id || raw.activity_id, 100);
  if (!date || !id) return null;
  if (kind === 'remove') return {op: kind, date, id};
  if (kind === 'retime') {
    const time = str(raw.time, 10);
    return time ? {op: kind, date, id, time} : null;
  }
  if (kind === 'set_activity_status') {
    const status = str(raw.status, 20);
    return ACTIVITY_STATUSES.has(status) ? {op: kind, date, id, status} : null;
  }
  if (kind === 'update_transport') {
    const op: any = {op: kind, date, id};
    if (raw.transit) op.transit = str(raw.transit, 40);
    if (raw.time) op.time = str(raw.time, 10);
    if (raw.note) op.note = str(raw.note, 200);
    if (raw.transport === null) op.transport = null;
    else if (raw.transport && typeof raw.transport === 'object') {
      const tr = cleanTransport(raw.transport);
      if (tr) op.transport = tr;
    }
    return (op.transit || op.time || op.note || op.transport !== undefined) ? op : null;
  }
  if (kind === 'replace') {
    const item = cleanItem(raw.item);
    if (!item.time || !item.title) return null;
    return {op: kind, date, id, item};
  }
  return null;
}
function cleanPatch(raw: any, fallbackScope: string, fallbackTarget: any,
                    expectedRevision: number | null, baseVersion: string, proposalId: string): any {
  if (!raw || typeof raw !== 'object') return null;
  const rawOps = Array.isArray(raw.ops) ? raw.ops :
    (Array.isArray(raw.operations) ? raw.operations : []);
  const ops: any[] = [];
  const perDay: Record<string, number> = {};
  for (const o of rawOps) {
    if (ops.length >= MAX_OPS) break;
    const op = cleanOp(o);
    if (!op) continue;
    const dates = new Set([op.date, op.from_date, op.to_date].filter(Boolean));
    if ([...dates].some(d => (perDay[d] || 0) >= MAX_OPS_PER_DAY)) continue;
    for (const d of dates) perDay[d] = (perDay[d] || 0) + 1;
    ops.push(op);
  }
  if (!ops.length) return null;

  const scope = SCOPES.has(str(raw.scope, 20)) ? str(raw.scope, 20) : fallbackScope;
  const target = raw.target && typeof raw.target === 'object' ? raw.target : fallbackTarget;
  const cleanTarget: any = {};
  if (isoDate(target?.date)) cleanTarget.date = isoDate(target.date);
  if (isoDate(target?.start_date)) cleanTarget.start_date = isoDate(target.start_date);
  if (isoDate(target?.end_date)) cleanTarget.end_date = isoDate(target.end_date);
  if (target?.activity_id) cleanTarget.activity_id = str(target.activity_id, 100);

  const booking_impacts = (Array.isArray(raw.booking_impacts) ? raw.booking_impacts : [])
    .filter((x: any) => x && typeof x === 'object')
    .slice(0, 20)
    .map((x: any) => ({
      booking_id: str(x.booking_id, 100),
      from: str(x.from, 30), to: str(x.to, 30), note: str(x.note, 200)
    }))
    .filter((x: any) => x.booking_id);
  const evidence = (Array.isArray(raw.evidence) ? raw.evidence : [])
    .filter((x: any) => x && typeof x === 'object')
    .slice(0, 20)
    .map((x: any) => ({
      source: ['official', 'user', 'provider'].includes(str(x.source, 20)) ? str(x.source, 20) : 'provider',
      title: str(x.title, 120), url: str(x.url, 500), observed_at: str(x.observed_at, 40)
    }))
    .filter((x: any) => x.title || x.url);
  const unverified = (Array.isArray(raw.unverified) ? raw.unverified : [])
    .slice(0, 20).map((x: any) => str(x, 200)).filter(Boolean);
  let extra = Number(raw.estimated_extra_cost_jpy);
  if (!Number.isFinite(extra) || extra < 0) extra = 0;
  extra = Math.min(Math.round(extra), 10000000);

  return {
    proposal_id: proposalId,
    schema_version: 2,
    title: str(raw.title, 60) || '行程调整',
    summary: str(raw.summary, 300),
    reason: str(raw.reason, 300),
    scope, target: cleanTarget,
    ops,
    booking_impacts,
    evidence,
    unverified,
    estimated_extra_cost_jpy: extra,
    base_version: baseVersion,
    expected_revision: expectedRevision
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: CORS});
  if (req.method !== 'POST') return json({error: 'METHOD_NOT_ALLOWED'}, 405);

  if (!SB_URL || !SERVICE) return json({error: '服务端未配置 Supabase 环境变量'}, 500);
  if (!DEEPSEEK_KEY) return json({error: '服务端未配置 DEEPSEEK_API_KEY'}, 500);

  // 不在这里强比对 apikey：新版 sb_publishable_ key 与运行时注入的
  // SUPABASE_ANON_KEY 可能不是同一个值。函数以房间码作为能力凭证，
  // 且 --no-verify-jwt 下 apikey 本来就不是秘密。
  // 全量 trip_brief 会随请求发送（约 10-20KB），上限放宽到 256KB。
  const clen = Number(req.headers.get('content-length') || 0);
  if (clen > 262144) return json({error: '请求过大'}, 413);

  let body: any;
  try { body = await req.json(); } catch { return json({error: '请求不是 JSON'}, 400); }

  const code = String(body.roomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$/.test(code)) return json({error: '房间码格式不对'}, 400);

  const message = String(body.message || '').trim().slice(0, 1000);
  if (!message) return json({error: '消息为空'}, 400);

  const context = body.context && typeof body.context === 'object' ? body.context : {};
  const memories = Array.isArray(body.memories) ? body.memories.slice(0, 30) : [];
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const member = body.member === 'm2' ? 'm2' : 'm1';
  const requestId = String(body.request_id || body.requestId || '').slice(0, 100);
  const rawExpected = body.expected_revision ?? context.expected_revision;
  const expectedRevision = (rawExpected === null || rawExpected === undefined || rawExpected === '')
    ? null : (Number.isFinite(Number(rawExpected)) ? Number(rawExpected) : null);
  const baseVersion = String(context.base_version || body.base_version || '').slice(0, 100);
  const scope = SCOPES.has(String(body.scope || context.scope || ''))
    ? String(body.scope || context.scope) : 'day';
  const target = body.target && typeof body.target === 'object'
    ? body.target : (context.target && typeof context.target === 'object' ? context.target : {});

  // 房间码即能力凭证：只查是否存在。
  const roomRes = await fetch(
    `${SB_URL}/rest/v1/trip_rooms?code=eq.${encodeURIComponent(code)}&select=id`,
    {headers: svcHeaders()}
  );
  if (!roomRes.ok) {
    const detail = await roomRes.text().catch(() => '');
    console.error('trip_rooms query failed', roomRes.status, detail.slice(0, 300));
    return json({error: '数据库查询失败', status: roomRes.status}, 502);
  }
  const rooms = await roomRes.json();
  if (!Array.isArray(rooms) || !rooms[0]?.id) return json({error: '房间码不存在'}, 404);
  const roomId = rooms[0].id;

  // 生成前先比对服务器 head，避免拿过期上下文浪费一次模型调用。
  // trip_heads 未创建（未运行 v0.5 migration）时静默跳过。
  if (expectedRevision != null) {
    const headRes = await fetch(
      `${SB_URL}/rest/v1/trip_heads?room_id=eq.${roomId}&select=head_revision`,
      {headers: svcHeaders()}
    );
    if (headRes.ok) {
      const heads = await headRes.json().catch(() => []);
      const head = Number(heads?.[0]?.head_revision) || 0;
      if (head !== expectedRevision) {
        return json({
          error: '行程版本已变化，请先同步再重新生成方案',
          code: 'REVISION_CONFLICT', head
        }, 409);
      }
    }
  }

  // 每房间 24 小时配额。
  const since = new Date(Date.now() - 86400000).toISOString();
  const countRes = await fetch(
    `${SB_URL}/rest/v1/agent_runs?room_id=eq.${roomId}&created_at=gte.${encodeURIComponent(since)}&select=id`,
    {headers: svcHeaders({Prefer: 'count=exact', Range: '0-0'})}
  );
  const range = countRes.headers.get('content-range') || '';
  const used = Number(range.split('/')[1] || 0);
  if (Number.isFinite(used) && used >= DAILY_LIMIT) {
    return json({error: `今天的 AI 配额已用完（${DAILY_LIMIT} 次），请明天再试`}, 429);
  }

  // 先记一次调用，失败也计数，防止刷接口。
  await fetch(`${SB_URL}/rest/v1/agent_runs`, {
    method: 'POST',
    headers: svcHeaders({Prefer: 'return=minimal'}),
    body: JSON.stringify({room_id: roomId, member, ok: true})
  }).catch(() => {});

  const userPayload = JSON.stringify({
    request: message,
    request_id: requestId,
    scope,
    target,
    expected_revision: expectedRevision,
    base_version: baseVersion,
    context,
    memories,
    history
  });

  let dsRes: Response;
  try {
    dsRes = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + DEEPSEEK_KEY
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.4,
        max_tokens: 1800,
        response_format: {type: 'json_object'},
        messages: [
          {role: 'system', content: SYSTEM},
          {role: 'user', content: userPayload}
        ]
      }),
      signal: AbortSignal.timeout(28000)
    });
  } catch (e) {
    return json({error: 'DeepSeek 请求超时或网络失败'}, 504);
  }

  if (!dsRes.ok) {
    const t = await dsRes.text().catch(() => '');
    const status = dsRes.status === 429 ? 429 : 502;
    return json({error: status === 429 ? 'DeepSeek 限流，请稍后再试' : 'DeepSeek 返回错误（' + dsRes.status + '）' + (t ? '' : '')}, status);
  }

  const ds = await dsRes.json().catch(() => null);
  const content = ds?.choices?.[0]?.message?.content;
  if (!content) return json({error: 'DeepSeek 空回复'}, 502);

  const parsed = extractJson(content);
  if (!parsed || typeof parsed !== 'object') {
    return json({reply: String(content).slice(0, 1500), patch: null});
  }

  const proposalId = (requestId ? 'ai_' + requestId : 'ai_' + crypto.randomUUID()).slice(0, 100);
  const patch = cleanPatch(parsed.patch, scope, target, expectedRevision, baseVersion, proposalId);

  return json({
    reply: String(parsed.reply || '').slice(0, 1500) || '我看过行程了，但这次没有给出调整。',
    patch,
    request_id: requestId,
    scope,
    target,
    expected_revision: expectedRevision,
    base_version: baseVersion
  });
});
