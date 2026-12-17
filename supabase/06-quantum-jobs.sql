-- Run once in Supabase SQL Editor before enabling real quantum execution.
-- No changes to existing chat tables or policies.
begin;
create table if not exists public.quantum_jobs (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 provider_id text unique,
 backend text,
 status text not null default 'reserved' check (status in ('reserved','submitted','completed','failed'))
);
alter table public.quantum_jobs enable row level security;
revoke all on public.quantum_jobs from public, anon, authenticated;
grant select, insert, update on public.quantum_jobs to service_role;
create index if not exists quantum_jobs_created on public.quantum_jobs(created_at);

create or replace function public.quantum_reserve(p_id uuid, p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare day_start timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
begin
  -- One lock for the whole site, including concurrent serverless instances.
  perform pg_advisory_xact_lock(721940021);
  if not exists(select 1 from auth.users where id=p_user and is_anonymous is not true) then
    return jsonb_build_object('allowed',false);
  end if;
  -- Any ambiguous submission blocks further submissions until manually reconciled.
  if exists(select 1 from public.quantum_jobs where status='reserved')
     or (select count(*) from public.quantum_jobs where created_at>=day_start)>=5
     or exists(select 1 from public.quantum_jobs where user_id=p_user and created_at>=day_start)
     or exists(select 1 from public.quantum_jobs where user_id=p_user and status='submitted') then
    return jsonb_build_object('allowed',false);
  end if;
  insert into public.quantum_jobs(id,user_id) values(p_id,p_user);
  return jsonb_build_object('allowed',true);
end;
$$;
revoke all on function public.quantum_reserve(uuid,uuid) from public,anon,authenticated;
grant execute on function public.quantum_reserve(uuid,uuid) to service_role;
commit;
