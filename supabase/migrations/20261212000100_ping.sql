-- A harmless function the public key can call, so the scheduled keep-awake job
-- can reach the dev database without holding its secret key. Reads no tables.

create or replace function public.ping()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
  select now();
$$;

revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated, service_role;
