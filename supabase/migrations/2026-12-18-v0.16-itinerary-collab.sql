-- JP2026 v0.16 行程多人协作增量迁移：原子恢复到指定 revision / 原始行程
-- 在 Supabase Dashboard → SQL Editor 中整段运行一次（可重复执行）。
--
-- 前置：已运行 supabase/schema.sql 与
--       supabase/migrations/2026-12-09-v0.5-revisions.sql
--
-- 设计：
--   * 仍复用现有 trip_heads / trip_revisions、房间码 + RPC-only 权限模型，
--     不启用 Supabase Auth；未持有房间码的匿名访问者无法调用这些 RPC。
--   * 手动编辑与 AI 调整都走 trip_commit（CAS）；本迁移只新增 trip_restore，
--     让“恢复原始行程 / 恢复到某个版本”用一个事务原子完成，而不是客户端逐条撤销。
--   * trip_restore 不删除历史：把所有 revision > p_target_revision 且仍生效的
--     apply revision 标记 undone_at，并写入一条 kind='undo' 的审计 revision。
--   * 若客户端尚未运行本迁移，页面会降级为逐条调用 trip_undo（仍走 CAS）。
--
-- 安全：
--   * anon / authenticated 对表无直接权限；只 grant execute 给 anon。
--   * 函数 security definer + 固定 search_path + 全限定表名。
--   * service_role key 仍只用于 Edge Function，绝不进网页。

-- 1. 确保记录修改者 / 时间的字段存在（旧库从 v0.5 升级时通常已有） --------
alter table public.trip_revisions
  add column if not exists author text not null default 'm1';
alter table public.trip_revisions
  add column if not exists created_at timestamptz not null default now();
alter table public.trip_revisions
  add column if not exists undone_at timestamptz;
alter table public.trip_revisions
  add column if not exists undo_revision bigint;

-- 2. 先删旧函数，避免 PostgREST 重载歧义 --------------------------------
drop function if exists public.trip_restore(text, bigint, bigint, text);

-- 3. 恢复：把 revision > target 的生效 apply revision 原子标记撤销 ---------
create or replace function public.trip_restore(
  p_code              text,
  p_target_revision   bigint default 0,
  p_expected_revision bigint default null,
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
  v_target   bigint := greatest(0, coalesce(p_target_revision, 0));
  v_member   text := case when p_member = 'm2' then 'm2' else 'm1' end;
  v_rev      bigint;
  v_count    integer := 0;
  v_head_row public.trip_heads;
begin
  if v_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{12}$' then
    raise exception 'BAD_CODE';
  end if;

  select id into v_room_id from public.trip_rooms where code = v_code;
  if v_room_id is null then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  insert into public.trip_heads (room_id)
  values (v_room_id)
  on conflict (room_id) do nothing;

  select * into v_head_row
    from public.trip_heads
   where room_id = v_room_id
     for update;
  v_head := coalesce(v_head_row.head_revision, 0);

  if p_expected_revision is not null and p_expected_revision <> v_head then
    raise exception 'REVISION_CONFLICT:%', v_head;
  end if;
  if v_target > v_head then
    raise exception 'BAD_TARGET_REVISION';
  end if;

  select count(*) into v_count
    from public.trip_revisions
   where room_id = v_room_id
     and kind = 'apply'
     and undone_at is null
     and revision > v_target;

  if v_count = 0 then
    return jsonb_build_object(
      'duplicate', true,
      'head', v_head,
      'revision', null,
      'undone_count', 0,
      'target_revision', v_target
    );
  end if;

  v_rev := v_head + 1;

  insert into public.trip_revisions
    (room_id, revision, parent_revision, kind, proposal_id, scope, target,
     title, summary, reason, operations, inverse, booking_impacts, evidence,
     unverified, estimated_extra_cost_jpy, base_version, expected_revision,
     author, undone_at)
  values
    (v_room_id, v_rev, v_head, 'undo', 'restore:' || v_rev, 'full',
     jsonb_build_object('target_revision', v_target),
     left(case when v_target = 0 then '恢复到原始行程'
               else '恢复到 rev ' || v_target end, 60),
     '恢复操作：撤销 rev ' || (v_target + 1) || ' 之后的 ' || v_count || ' 条生效调整',
     'restore', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
     '[]'::jsonb, null,
     left(coalesce(v_head_row.base_version, ''), 100),
     p_expected_revision, v_member, now());

  update public.trip_revisions
     set undone_at = now(), undo_revision = v_rev
   where room_id = v_room_id
     and kind = 'apply'
     and undone_at is null
     and revision > v_target;

  update public.trip_heads
     set head_revision = v_rev,
         updated_at = now(),
         updated_by = v_member
   where room_id = v_room_id;

  update public.trip_rooms set last_seen = now() where id = v_room_id;

  return jsonb_build_object(
    'duplicate', false,
    'revision', v_rev,
    'head', v_rev,
    'undone_count', v_count,
    'target_revision', v_target
  );
end;
$$;

-- 4. 只允许匿名角色调用（仍需 12 位房间码；表本身无直接权限） -----------
revoke all on function public.trip_restore(text, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.trip_restore(text, bigint, bigint, text) to anon;

notify pgrst, 'reload schema';
