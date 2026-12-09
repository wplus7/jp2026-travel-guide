-- JP2026 v0.5 增量迁移：行程 Revision（CAS 提交 / 撤销 / 拉取）
-- 在 Supabase Dashboard → SQL Editor 中整段运行一次。可重复执行。
--
-- 设计：
--   * 基线（Base）仍是构建时注入的只读行程；这里只存“相对基线的调整”。
--   * 每次结构调整生成一条不可变 revision，head 指向最新 revision。
--   * 提交必须带 expected_revision；服务端用行锁做 compare-and-swap，
--     两个手机同时改时后到者会收到 REVISION_CONFLICT，不会静默覆盖。
--   * 撤销不删除历史，而是写一条 kind='undo' 的 revision，并把原 revision
--     标记 undone_at；客户端据此不再应用原调整。
--   * 仍是房间码即共享密钥的模型，不启用 Supabase Auth（两人行程的取舍，
--     见 docs/决策记录.md）；房间码持有人可读写本房间，符合当前威胁模型。
--
-- 安全：
--   * anon / authenticated 对表无直接权限，只能调用下面三个 RPC。
--   * 函数 security definer + 固定 search_path + 全限定表名。
--   * service_role key 仍只用于 Edge Function，绝不进网页。

-- 1. 表 -----------------------------------------------------------------
create table if not exists public.trip_heads (
  room_id       uuid primary key references public.trip_rooms(id) on delete cascade,
  head_revision bigint not null default 0,
  base_version  text not null default '',
  updated_at    timestamptz not null default now(),
  updated_by    text not null default 'm1'
);

create table if not exists public.trip_revisions (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.trip_rooms(id) on delete cascade,
  revision      bigint not null,
  parent_revision bigint not null default 0,
  kind          text not null default 'apply' check (kind in ('apply', 'undo')),
  proposal_id   text not null,
  scope         text not null default 'day' check (scope in ('item', 'day', 'range', 'remaining', 'full')),
  target        jsonb not null default '{}'::jsonb,
  title         text not null default '',
  summary       text not null default '',
  reason        text not null default '',
  operations    jsonb not null default '[]'::jsonb,
  inverse       jsonb not null default '[]'::jsonb,
  booking_impacts jsonb not null default '[]'::jsonb,
  evidence      jsonb not null default '[]'::jsonb,
  unverified    jsonb not null default '[]'::jsonb,
  estimated_extra_cost_jpy integer,
  base_version  text not null default '',
  expected_revision bigint,
  author        text not null default 'm1' check (author in ('m1', 'm2')),
  created_at    timestamptz not null default now(),
  undone_at     timestamptz,
  undo_revision bigint,
  unique (room_id, revision),
  unique (room_id, proposal_id)
);

create index if not exists trip_revisions_room_rev_idx
  on public.trip_revisions (room_id, revision);

alter table public.trip_heads enable row level security;
alter table public.trip_revisions enable row level security;

revoke all on table public.trip_heads from anon, authenticated;
revoke all on table public.trip_revisions from anon, authenticated;

-- 2. 先删旧函数，避免 PostgREST 重载歧义 --------------------------------
drop function if exists public.trip_commit(text, bigint, jsonb, text);
drop function if exists public.trip_revisions(text, bigint);
drop function if exists public.trip_undo(text, bigint, bigint, text);

-- 3. 提交一条 revision（compare-and-swap） ------------------------------
create or replace function public.trip_commit(
  p_code              text,
  p_expected_revision bigint,
  p_proposal          jsonb,
  p_member            text default 'm1'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code     text := upper(replace(coalesce(p_code, ''), '-', ''));
  v_room_id  uuid;
  v_head     bigint;
  v_rev      bigint;
  v_proposal jsonb := coalesce(p_proposal, '{}'::jsonb);
  v_ops      jsonb;
  v_member   text := case when p_member = 'm2' then 'm2' else 'm1' end;
  v_scope    text := coalesce(nullif(p_proposal->>'scope', ''), 'day');
  v_pid      text;
  v_existing public.trip_revisions;
begin
  if v_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$' then
    raise exception 'BAD_CODE';
  end if;
  if jsonb_typeof(v_proposal) <> 'object' then
    raise exception 'BAD_PROPOSAL';
  end if;

  select id into v_room_id from public.trip_rooms where code = v_code;
  if v_room_id is null then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  v_ops := case
    when jsonb_typeof(v_proposal->'operations') = 'array' then v_proposal->'operations'
    when jsonb_typeof(v_proposal->'ops') = 'array' then v_proposal->'ops'
    else '[]'::jsonb
  end;
  if jsonb_array_length(v_ops) = 0 then raise exception 'BAD_PROPOSAL'; end if;
  if jsonb_array_length(v_ops) > 60 then raise exception 'TOO_MANY_OPS'; end if;
  if v_scope not in ('item', 'day', 'range', 'remaining', 'full') then v_scope := 'day'; end if;
  if jsonb_typeof(coalesce(v_proposal->'target', '{}'::jsonb)) <> 'object' then
    raise exception 'BAD_PROPOSAL';
  end if;

  v_pid := nullif(v_proposal->>'proposal_id', '');
  if v_pid is null then
    v_pid := 'proposal_' || replace(gen_random_uuid()::text, '-', '');
  end if;
  if length(v_pid) > 100 then raise exception 'BAD_PROPOSAL'; end if;

  -- 幂等：网络重试同一个 proposal_id 时直接返回已提交版本。
  select * into v_existing
    from public.trip_revisions
   where room_id = v_room_id and proposal_id = v_pid;
  if found then
    -- 重试可能发生在后续 revision 之后；head 必须返回当前值，
    -- 否则客户端会拿旧 head 做下一次 CAS。
    select coalesce(head_revision, 0) into v_head
      from public.trip_heads where room_id = v_room_id;
    return jsonb_build_object(
      'duplicate', true,
      'revision', v_existing.revision,
      'parent_revision', v_existing.parent_revision,
      'proposal_id', v_existing.proposal_id,
      'head', greatest(coalesce(v_head, 0), v_existing.revision)
    );
  end if;

  insert into public.trip_heads (room_id)
  values (v_room_id)
  on conflict (room_id) do nothing;

  select head_revision into v_head
    from public.trip_heads
   where room_id = v_room_id
     for update;

  if p_expected_revision is not null and p_expected_revision <> v_head then
    raise exception 'REVISION_CONFLICT:%', v_head;
  end if;

  v_rev := v_head + 1;

  insert into public.trip_revisions
    (room_id, revision, parent_revision, kind, proposal_id, scope, target,
     title, summary, reason, operations, inverse, booking_impacts, evidence,
     unverified, estimated_extra_cost_jpy, base_version, expected_revision, author)
  values
    (v_room_id, v_rev, v_head, 'apply', v_pid, v_scope,
     coalesce(v_proposal->'target', '{}'::jsonb),
     left(coalesce(v_proposal->>'title', ''), 60),
     left(coalesce(v_proposal->>'summary', ''), 300),
     left(coalesce(v_proposal->>'reason', ''), 300),
     v_ops,
     case when jsonb_typeof(v_proposal->'inverse') = 'array' then v_proposal->'inverse' else '[]'::jsonb end,
     case when jsonb_typeof(v_proposal->'booking_impacts') = 'array' then v_proposal->'booking_impacts' else '[]'::jsonb end,
     case when jsonb_typeof(v_proposal->'evidence') = 'array' then v_proposal->'evidence' else '[]'::jsonb end,
     case when jsonb_typeof(v_proposal->'unverified') = 'array' then v_proposal->'unverified' else '[]'::jsonb end,
     case when coalesce(v_proposal->>'estimated_extra_cost_jpy', '') ~ '^-?[0-9]{1,9}$'
          then (v_proposal->>'estimated_extra_cost_jpy')::integer else null end,
     left(coalesce(v_proposal->>'base_version', ''), 100),
     p_expected_revision,
     v_member);

  update public.trip_heads
     set head_revision = v_rev,
         base_version = left(coalesce(v_proposal->>'base_version', base_version), 100),
         updated_at = now(),
         updated_by = v_member
   where room_id = v_room_id;

  update public.trip_rooms set last_seen = now() where id = v_room_id;

  return jsonb_build_object(
    'duplicate', false,
    'revision', v_rev,
    'parent_revision', v_head,
    'proposal_id', v_pid,
    'head', v_rev
  );
end;
$$;

-- 4. 拉取全部 revision（两人 11 天量级很小；撤销会回写旧行状态） --------
create or replace function public.trip_revisions(
  p_code  text,
  p_since bigint default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code    text := upper(replace(coalesce(p_code, ''), '-', ''));
  v_room_id uuid;
  v_head    bigint := 0;
  v_rows    jsonb;
begin
  if v_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$' then
    raise exception 'BAD_CODE';
  end if;
  select id into v_room_id from public.trip_rooms where code = v_code;
  if v_room_id is null then raise exception 'ROOM_NOT_FOUND'; end if;

  select coalesce(head_revision, 0) into v_head
    from public.trip_heads where room_id = v_room_id;
  v_head := coalesce(v_head, 0);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id,
           'revision', revision,
           'parent_revision', parent_revision,
           'kind', kind,
           'proposal_id', proposal_id,
           'scope', scope,
           'target', target,
           'title', title,
           'summary', summary,
           'reason', reason,
           'operations', operations,
           'inverse', inverse,
           'booking_impacts', booking_impacts,
           'evidence', evidence,
           'unverified', unverified,
           'estimated_extra_cost_jpy', estimated_extra_cost_jpy,
           'base_version', base_version,
           'expected_revision', expected_revision,
           'author', author,
           'created_at', created_at,
           'undone_at', undone_at,
           'undo_revision', undo_revision
         ) order by revision), '[]'::jsonb)
    into v_rows
    from public.trip_revisions
   where room_id = v_room_id
     and revision > coalesce(p_since, 0);

  return jsonb_build_object(
    'head', v_head,
    'revisions', v_rows,
    'server_now', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );
end;
$$;

-- 5. 撤销：写一条 undo revision，保留完整历史 --------------------------
create or replace function public.trip_undo(
  p_code              text,
  p_revision          bigint,
  p_expected_revision bigint,
  p_member            text default 'm1'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code    text := upper(replace(coalesce(p_code, ''), '-', ''));
  v_room_id uuid;
  v_head    bigint;
  v_orig    public.trip_revisions;
  v_rev     bigint;
  v_member  text := case when p_member = 'm2' then 'm2' else 'm1' end;
begin
  if v_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$' then raise exception 'BAD_CODE'; end if;
  select id into v_room_id from public.trip_rooms where code = v_code;
  if v_room_id is null then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_orig
    from public.trip_revisions
   where room_id = v_room_id and revision = p_revision and kind = 'apply';
  if not found then raise exception 'REVISION_NOT_FOUND'; end if;
  if v_orig.undone_at is not null then
    select coalesce(head_revision, 0) into v_head
      from public.trip_heads where room_id = v_room_id;
    return jsonb_build_object('duplicate', true, 'head', coalesce(v_head, 0),
      'revision', p_revision, 'undo_revision', v_orig.undo_revision);
  end if;

  insert into public.trip_heads (room_id) values (v_room_id)
  on conflict (room_id) do nothing;
  select head_revision into v_head
    from public.trip_heads where room_id = v_room_id for update;

  if p_expected_revision is not null and p_expected_revision <> v_head then
    raise exception 'REVISION_CONFLICT:%', v_head;
  end if;

  v_rev := v_head + 1;

  insert into public.trip_revisions
    (room_id, revision, parent_revision, kind, proposal_id, scope, target,
     title, summary, reason, operations, inverse, booking_impacts, evidence,
     unverified, estimated_extra_cost_jpy, base_version, expected_revision,
     author, undone_at)
  values
    (v_room_id, v_rev, v_head, 'undo', 'undo:' || v_orig.id::text,
     v_orig.scope, v_orig.target, left('撤销：' || v_orig.title, 60),
     '撤销 rev ' || p_revision, '', v_orig.inverse, v_orig.operations,
     '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, null, v_orig.base_version,
     p_expected_revision, v_member, now());

  update public.trip_revisions
     set undone_at = now(), undo_revision = v_rev
   where id = v_orig.id;

  update public.trip_heads
     set head_revision = v_rev, updated_at = now(), updated_by = v_member
   where room_id = v_room_id;

  update public.trip_rooms set last_seen = now() where id = v_room_id;

  return jsonb_build_object('duplicate', false, 'revision', p_revision,
    'undo_revision', v_rev, 'head', v_rev);
end;
$$;

-- 6. 只允许匿名角色调用三个函数 ----------------------------------------
revoke all on function public.trip_commit(text, bigint, jsonb, text) from public, anon, authenticated;
revoke all on function public.trip_revisions(text, bigint) from public, anon, authenticated;
revoke all on function public.trip_undo(text, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.trip_commit(text, bigint, jsonb, text) to anon;
grant execute on function public.trip_revisions(text, bigint) to anon;
grant execute on function public.trip_undo(text, bigint, bigint, text) to anon;

notify pgrst, 'reload schema';
