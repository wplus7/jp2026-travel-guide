-- 2026-12-10 · Edge Function 直连 PostgREST 所需的 service_role 权限
--
-- 背景：schema.sql 只 revoke 了 anon / authenticated 的表权限，没有显式
-- grant 给 service_role。部分新项目不会自动把 public 表的默认权限授给
-- service_role，于是 Edge Function 用 sb_secret_ 查询 trip_rooms 时返回
-- 403（Postgres 先检查表权限，再检查 RLS；缺 grant 时连 service_role 也拒）。
--
-- 本文件可重复执行，不影响 anon / authenticated：它们仍然没有直接表权限，
-- 只能走 trip_create / trip_sync / trip_commit 等 security definer RPC。

grant usage on schema public to service_role;

grant select, insert, update, delete
  on all tables in schema public
  to service_role;

grant usage, select
  on all sequences in schema public
  to service_role;

-- 之后新建的表 / 序列也自动授权（仅对当前执行角色创建的对象生效）。
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;

-- 让 PostgREST 立即刷新权限缓存。
notify pgrst, 'reload schema';
