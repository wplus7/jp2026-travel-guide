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
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || '';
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
  return {
    apikey: SERVICE,
    Authorization: 'Bearer ' + SERVICE,
    'Content-Type': 'application/json',
    ...extra
  };
}

const SYSTEM = `你是 Japan Trip Agent，一对情侣 2026-12-24 至 2027-01-03 日本行程的旅行管家。

你的任务：根据旅行者当前状态、当天行程、已预订事实和长期记忆，提出一个"临时调整"方案。

硬规则：
1. 只调整 context.today 里的行程；不要跨天重排整趟旅行。
2. locked=true 的航班、入住、退房、门票、高速巴士绝对不能改。
3. 一次最多 12 个 op，优先少改；不要删除吃饭和休息。
4. 只能使用 context.today.items 里存在的 id；不要编造 id。
5. 不安排不可能的时间（例如 30 分钟内跨城）。
6. 如果信息不足，patch 设为 null，先用一句话问清楚。
7. 语气简短、具体、像同行的朋友；不要输出 Markdown 表格。

只输出一个 JSON 对象，格式：
{
  "reply": "给旅行者看的中文说明，2-4 句",
  "patch": {
    "title": "不超过 20 字的方案名",
    "summary": "一句话说明影响",
    "ops": [
      {"op":"insert","date":"YYYY-MM-DD","after":"已有 item id","item":{"time":"HH:MM","title":"","desc":"","icon":"food"}},
      {"op":"retime","date":"YYYY-MM-DD","id":"item id","time":"HH:MM"},
      {"op":"replace","date":"YYYY-MM-DD","id":"item id","item":{"time":"HH:MM","title":"","desc":"","icon":"shop"}},
      {"op":"remove","date":"YYYY-MM-DD","id":"item id"}
    ]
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: CORS});
  if (req.method !== 'POST') return json({error: 'METHOD_NOT_ALLOWED'}, 405);

  if (!SB_URL || !SERVICE) return json({error: '服务端未配置 Supabase 环境变量'}, 500);
  if (!DEEPSEEK_KEY) return json({error: '服务端未配置 DEEPSEEK_API_KEY'}, 500);

  const apikey = req.headers.get('apikey') || '';
  if (ANON && apikey && apikey !== ANON) return json({error: '无效的 anon key'}, 401);

  const clen = Number(req.headers.get('content-length') || 0);
  if (clen > 65536) return json({error: '请求过大'}, 413);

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

  // 房间码即能力凭证：只查是否存在。
  const roomRes = await fetch(
    `${SB_URL}/rest/v1/trip_rooms?code=eq.${encodeURIComponent(code)}&select=id`,
    {headers: svcHeaders()}
  );
  if (!roomRes.ok) return json({error: '数据库查询失败'}, 502);
  const rooms = await roomRes.json();
  if (!Array.isArray(rooms) || !rooms[0]?.id) return json({error: '房间码不存在'}, 404);
  const roomId = rooms[0].id;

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
        max_tokens: 1200,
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

  let patch = null;
  if (parsed.patch && typeof parsed.patch === 'object' && Array.isArray(parsed.patch.ops)) {
    const ops = parsed.patch.ops.filter((o: any) => o && typeof o === 'object').slice(0, 12);
    if (ops.length) {
      patch = {
        title: String(parsed.patch.title || '行程调整').slice(0, 60),
        summary: String(parsed.patch.summary || '').slice(0, 300),
        ops
      };
    }
  }

  return json({
    reply: String(parsed.reply || '').slice(0, 1500) || '我看过行程了，但这次没有给出调整。',
    patch
  });
});
