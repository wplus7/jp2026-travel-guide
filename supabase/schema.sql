-- JP2026 旅行账本：Supabase 初始化脚本
-- 在 Supabase Dashboard → SQL Editor 中整段粘贴运行一次。
--
-- v0.5 起，行程结构调整另需运行（可重复执行）：
--   supabase/migrations/2026-12-09-v0.5-revisions.sql
-- 它新增 trip_heads / trip_revisions 与 trip_commit / trip_revisions /
-- trip_undo 三个 RPC；未运行前把 data/sync.json 的 revisions 留空即可，
-- 页面会继续用 trip_records 里的 itinerary_patch 兼容模式。
-- v0.16 起，多人手动编辑 / 历史恢复还建议运行：
--   supabase/migrations/2026-12-18-v0.16-itinerary-collab.sql
-- 它新增 trip_restore 原子恢复 RPC；未运行前页面会降级为逐条 trip_undo。
--
-- 安全模型：
--   * anon / authenticated 对两张表没有任何直接权限；
--   * 只暴露 trip_create / trip_sync 两个 security definer 函数；
--   * 凭 12 位房间码访问，房间码即共享密钥（约 60 bit）。
--   * anon key 可以公开；service_role key 绝不要放进网页或仓库。

-- 1. 表 -----------------------------------------------------------------
create table if not exists public.trip_rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);

create table if not exists public.trip_records (
  room_id     uuid not null references public.trip_rooms(id) on delete cascade,
  rec_id      text not null,
  kind        text not null check (kind in ('expense', 'settings', 'memory', 'itinerary_patch')),
  payload     jsonb not null default '{}'::jsonb,
  deleted     boolean not null default false,
  updated_at  bigint not null,
  updated_by  text not null default 'm1',
  server_seq  bigserial not null,
  primary key (room_id, rec_id)
);

create index if not exists trip_records_room_seq_idx
  on public.trip_records (room_id, server_seq);

-- 旧库升级：把 kind 约束扩到记忆与行程调整（可重复执行）
alter table public.trip_records drop constraint if exists trip_records_kind_check;
alter table public.trip_records add constraint trip_records_kind_check
  check (kind in ('expense', 'settings', 'memory', 'itinerary_patch'));

-- AI 调用审计与配额（只给 Edge Function 的 service_role 使用）
create table if not exists public.agent_runs (
  id          bigserial primary key,
  room_id     uuid references public.trip_rooms(id) on delete cascade,
  member      text,
  ok          boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists agent_runs_room_time_idx
  on public.agent_runs (room_id, created_at desc);

alter table public.trip_rooms enable row level security;
alter table public.trip_records enable row level security;
alter table public.agent_runs enable row level security;

-- 2. 撤掉直接访问权限（RLS 之外再加一层） -------------------------------
revoke all on table public.trip_rooms from anon, authenticated;
revoke all on table public.trip_records from anon, authenticated;
revoke all on table public.agent_runs from anon, authenticated;

-- Edge Function 用 service_role 直连 PostgREST。部分项目不会自动给
-- service_role 授 public 表权限，缺 grant 时查询会返回 403。
grant usage on schema public to service_role;
grant select, insert, update, delete
  on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 3. 旧版本函数先删掉，避免 PostgREST 重载歧义 --------------------------
drop function if exists public.trip_create(text);
drop function if exists public.trip_create(text, jsonb);
drop function if exists public.trip_sync(text, bigint, jsonb);
drop function if exists public.trip_sync(text, bigint, jsonb, text);

-- 4. 创建房间 -----------------------------------------------------------
create or replace function public.trip_create(
  p_code    text,
  p_records jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code    text := upper(replace(coalesce(p_code, ''), '-', ''));
  v_room_id uuid;
  v_rec     jsonb;
  v_rec_id  text;
  v_kind    text;
  v_updated bigint;
  v_by      text;
  v_now     bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_cursor  bigint;
begin
  if v_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$' then
    raise exception 'BAD_CODE';
  end if;

  begin
    insert into public.trip_rooms (code) values (v_code) returning id into v_room_id;
  exception when unique_violation then
    raise exception 'CODE_TAKEN';
  end;

  for v_rec in select * from jsonb_array_elements(coalesce(p_records, '[]'::jsonb)) loop
    if jsonb_typeof(v_rec) <> 'object' then raise exception 'BAD_RECORD'; end if;
    v_rec_id := v_rec->>'rec_id';
    v_kind   := v_rec->>'kind';
    if v_rec_id is null or length(v_rec_id) = 0 or length(v_rec_id) > 100 then
      raise exception 'BAD_RECORD';
    end if;
    if v_kind is null or v_kind not in ('expense', 'settings', 'memory', 'itinerary_patch') then
      raise exception 'BAD_RECORD';
    end if;
    if jsonb_typeof(coalesce(v_rec->'payload', '{}'::jsonb)) <> 'object' then
      raise exception 'BAD_RECORD';
    end if;
    if coalesce(v_rec->>'updated_at', '') !~ '^[0-9]{1,15}$' then
      raise exception 'BAD_RECORD';
    end if;
    v_updated := (v_rec->>'updated_at')::bigint;
    if v_updated > v_now + 86400000 then
      raise exception 'BAD_RECORD';
    end if;
    v_by := coalesce(v_rec->>'updated_by', 'm1');
    if v_by not in ('m1', 'm2') then v_by := 'm1'; end if;

    insert into public.trip_records
      (room_id, rec_id, kind, payload, deleted, updated_at, updated_by)
    values
      (v_room_id, v_rec_id, v_kind, coalesce(v_rec->'payload', '{}'::jsonb),
       coalesce((v_rec->>'deleted')::boolean, false), v_updated, v_by)
    on conflict (room_id, rec_id) do update
      set kind = excluded.kind,
          payload = excluded.payload,
          deleted = excluded.deleted,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by,
          server_seq = nextval('public.trip_records_server_seq_seq')
      where (excluded.updated_at, excluded.updated_by) >
            (public.trip_records.updated_at, public.trip_records.updated_by);
  end loop;

  select coalesce(max(server_seq), 0) into v_cursor
    from public.trip_records where room_id = v_room_id;

  return jsonb_build_object(
    'room_id', v_room_id,
    'cursor', v_cursor,
    'server_now', v_now
  );
end;
$$;

-- 5. 同步（推送 + 拉取） ------------------------------------------------
create or replace function public.trip_sync(
  p_code    text,
  p_since   bigint default 0,
  p_records jsonb default '[]'::jsonb,
  p_member  text default 'm1'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code    text := upper(replace(coalesce(p_code, ''), '-', ''));
  v_room_id uuid;
  v_rec     jsonb;
  v_rec_id  text;
  v_kind    text;
  v_updated bigint;
  v_by      text;
  v_ids     text[] := array[]::text[];
  v_now     bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_cursor  bigint;
  v_rows    jsonb;
begin
  if v_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$' then
    raise exception 'BAD_CODE';
  end if;

  select id into v_room_id from public.trip_rooms where code = v_code;
  if v_room_id is null then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  update public.trip_rooms set last_seen = now() where id = v_room_id;

  for v_rec in select * from jsonb_array_elements(coalesce(p_records, '[]'::jsonb)) loop
    if jsonb_typeof(v_rec) <> 'object' then raise exception 'BAD_RECORD'; end if;
    v_rec_id := v_rec->>'rec_id';
    v_kind   := v_rec->>'kind';
    if v_rec_id is null or length(v_rec_id) = 0 or length(v_rec_id) > 100 then
      raise exception 'BAD_RECORD';
    end if;
    if v_kind is null or v_kind not in ('expense', 'settings', 'memory', 'itinerary_patch') then
      raise exception 'BAD_RECORD';
    end if;
    if jsonb_typeof(coalesce(v_rec->'payload', '{}'::jsonb)) <> 'object' then
      raise exception 'BAD_RECORD';
    end if;
    if coalesce(v_rec->>'updated_at', '') !~ '^[0-9]{1,15}$' then
      raise exception 'BAD_RECORD';
    end if;
    v_updated := (v_rec->>'updated_at')::bigint;
    if v_updated > v_now + 86400000 then
      raise exception 'BAD_RECORD';
    end if;
    v_by := coalesce(nullif(v_rec->>'updated_by', ''), nullif(p_member, ''), 'm1');
    if v_by not in ('m1', 'm2') then v_by := 'm1'; end if;

    v_ids := array_append(v_ids, v_rec_id);

    insert into public.trip_records
      (room_id, rec_id, kind, payload, deleted, updated_at, updated_by)
    values
      (v_room_id, v_rec_id, v_kind, coalesce(v_rec->'payload', '{}'::jsonb),
       coalesce((v_rec->>'deleted')::boolean, false), v_updated, v_by)
    on conflict (room_id, rec_id) do update
      set kind = excluded.kind,
          payload = excluded.payload,
          deleted = excluded.deleted,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by,
          server_seq = nextval('public.trip_records_server_seq_seq')
      where (excluded.updated_at, excluded.updated_by) >
            (public.trip_records.updated_at, public.trip_records.updated_by);
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
           'rec_id', rec_id,
           'kind', kind,
           'payload', payload,
           'deleted', deleted,
           'updated_at', updated_at,
           'updated_by', updated_by,
           'server_seq', server_seq
         ) order by server_seq), '[]'::jsonb)
    into v_rows
    from public.trip_records
   where room_id = v_room_id
     and (server_seq > coalesce(p_since, 0) or rec_id = any(v_ids));

  select coalesce(max(server_seq), 0) into v_cursor
    from public.trip_records where room_id = v_room_id;

  return jsonb_build_object(
    'room_id', v_room_id,
    'records', v_rows,
    'cursor', v_cursor,
    'server_now', v_now
  );
end;
$$;

-- 6. 只允许匿名角色调用这两个函数 --------------------------------------
revoke all on function public.trip_create(text, jsonb) from public, anon, authenticated;
revoke all on function public.trip_sync(text, bigint, jsonb, text) from public, anon, authenticated;
grant execute on function public.trip_create(text, jsonb) to anon;
grant execute on function public.trip_sync(text, bigint, jsonb, text) to anon;

-- 7. 让 PostgREST 立即刷新 schema cache --------------------------------
notify pgrst, 'reload schema';
