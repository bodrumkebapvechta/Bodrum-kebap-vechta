-- PHASE 1: run before production release; safe for old app.
-- No raw IP or message content is stored by this table.
begin;
create table if not exists public.contact_rate_slots (
  bucket text not null,
  window_start timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key(bucket, window_start)
);
alter table public.contact_rate_slots enable row level security;
revoke all on public.contact_rate_slots from public, anon, authenticated;
grant select, insert, update, delete on public.contact_rate_slots to service_role;
create or replace function public.contact_reserve_slot(client_hash text, message_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  slot timestamptz := to_timestamp(floor(extract(epoch from now()) / 600) * 600);
  accepted integer;
begin
  if client_hash !~ '^[a-f0-9]{64}$' or message_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  insert into public.contact_rate_slots as s(bucket,window_start,attempts)
  values ('ip:'||client_hash,slot,1)
  on conflict (bucket,window_start) do update set attempts = s.attempts+1 where s.attempts < 8
  returning attempts into accepted;
  if accepted is null then return false; end if;
  accepted := null;
  -- Same sender and normalized message: stop repeated duplicate submissions.
  insert into public.contact_rate_slots as s(bucket,window_start,attempts)
  values ('msg:'||client_hash||':'||message_hash,slot,1)
  on conflict (bucket,window_start) do update set attempts = s.attempts+1 where s.attempts < 3
  returning attempts into accepted;
  return accepted is not null;
end; $$;
revoke execute on function public.contact_reserve_slot(text,text) from public, anon, authenticated;
grant execute on function public.contact_reserve_slot(text,text) to service_role;

create or replace function public.contact_cleanup()
returns void language sql security invoker set search_path = '' as $$
  delete from public.contact_rate_slots where window_start < now()-interval '1 day';
  delete from public.kv_store
    where (key like 'contactmsg:%' or key like 'secret:contactmsg:%')
      and updated_at < (date_trunc('day',now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin');
$$;
revoke execute on function public.contact_cleanup() from public, anon, authenticated;
grant execute on function public.contact_cleanup() to service_role;
commit;
