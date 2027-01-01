-- Service-role-only RPC for optional Stempelkarte email backup.
-- Requires the existing public.kv_store(key text PRIMARY KEY, value jsonb).
-- No application-specific email address, activation code, or OTP is stored in cleartext.
create schema bk_recovery;
revoke all on schema bk_recovery from public, anon, authenticated;
grant usage on schema bk_recovery to service_role;

create table bk_recovery.links (
  card_key text primary key references public.kv_store(key) on delete cascade,
  issued text not null,
  mailbox text unique not null,
  linked_at timestamptz not null default now()
);
create table bk_recovery.grants (
  card_key text primary key references public.kv_store(key) on delete cascade,
  issued text not null,
  proof text not null,
  attempts integer not null default 0,
  expires timestamptz not null
);
create table bk_recovery.codes (
  challenge text primary key,
  card_key text references public.kv_store(key) on delete cascade,
  issued text,
  mailbox text not null,
  binding boolean not null,
  proof text not null,
  attempts integer not null default 0,
  expires timestamptz not null
);
create table bk_recovery.limits (
  bucket text primary key,
  uses integer not null,
  expires timestamptz not null
);
alter table bk_recovery.links enable row level security;
alter table bk_recovery.grants enable row level security;
alter table bk_recovery.codes enable row level security;
alter table bk_recovery.limits enable row level security;
revoke all on all tables in schema bk_recovery from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema bk_recovery to service_role;

create function public.bk_card_recovery(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  op text := p->>'op';
  k text := 'loyalty:' || (p->>'code');
  m text := p->>'mailbox';
  ts text;
  g bk_recovery.grants%rowtype;
  c bk_recovery.codes%rowtype;
  b record;
  n integer;
  invalid constant jsonb := '{"error":"invalid"}';
  ok constant jsonb := '{"ok":true}';
begin
  if op = 'status' then return ok; end if;
  delete from bk_recovery.codes where expires <= now();
  delete from bk_recovery.grants where expires <= now();
  delete from bk_recovery.limits where expires <= now();

  -- Upserts serialize each bucket even when multiple server instances run.
  -- Rejected attempts are committed as well.
  for b in select * from jsonb_to_recordset(p->'limits') as x(id text, cap integer, seconds integer) order by id
  loop
    insert into bk_recovery.limits as l values(b.id, 1, now()+make_interval(secs=>b.seconds))
      on conflict (bucket) do update set uses = l.uses+1 returning uses into n;
    if n > b.cap then return '{"error":"limited"}'; end if;
  end loop;

  if op in ('approve','bind') then
    select value->>'createdAt' into ts from public.kv_store where key=k for update;
    if ts is null or ts='' then return invalid; end if;
    delete from bk_recovery.links where card_key=k and issued<>ts;
    if exists(select from bk_recovery.links where card_key=k) then
      if op='approve' then return '{"error":"bound"}'; end if;
      return invalid;
    end if;
    if op='approve' then
      delete from bk_recovery.codes where card_key=k and binding;
      insert into bk_recovery.grants values (k,ts,p->>'approval',0,now()+interval '10 minutes')
        on conflict (card_key) do update set issued=excluded.issued, proof=excluded.proof,
          attempts=0, expires=excluded.expires;
      return ok;
    end if;
    select * into g from bk_recovery.grants where card_key=k and issued=ts and expires>now() for update;
    if not found or g.attempts>=5 then return invalid; end if;
    if g.proof is distinct from (p->>'approval') then
      update bk_recovery.grants set attempts=attempts+1 where card_key=k;
      return invalid;
    end if;
    delete from bk_recovery.grants where card_key=k;
  end if;

  if op in ('bind','recover') then
    if op='recover' then
      -- A challenge for an unlinked address must never acquire a later link.
      select card_key,issued into k,ts from bk_recovery.links where mailbox=m;
    end if;
    insert into bk_recovery.codes(challenge,card_key,issued,mailbox,binding,proof,expires)
      values(p->>'challenge',k,ts,m,op='bind',p->>'proof',now()+interval '10 minutes');
    return ok;
  end if;

  if op='verify' then
    select * into c from bk_recovery.codes where challenge=p->>'challenge' and expires>now() for update;
    if not found or c.attempts>=5 then return invalid; end if;
    if c.proof is distinct from (p->>'proof') then
      update bk_recovery.codes set attempts=attempts+1 where challenge=c.challenge;
      return invalid;
    end if;
    -- The challenge is consumed transactionally even if binding fails.
    delete from bk_recovery.codes where challenge=c.challenge;
    if c.card_key is null or not exists(select from public.kv_store
       where key=c.card_key and value->>'createdAt'=c.issued) then return invalid; end if;
    if c.binding then
      insert into bk_recovery.links(card_key,issued,mailbox) values(c.card_key,c.issued,c.mailbox)
        on conflict do nothing;
      if not found then return invalid; end if;
    elsif not exists(select from bk_recovery.links where mailbox=c.mailbox and card_key=c.card_key and issued=c.issued)
      then return invalid;
    end if;
    return jsonb_build_object('ok',true,'code',substr(c.card_key,9));
  end if;
  return invalid;
end $$;
revoke all on function public.bk_card_recovery(jsonb) from public,anon,authenticated;
grant execute on function public.bk_card_recovery(jsonb) to service_role;
