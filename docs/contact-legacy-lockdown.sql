-- PHASE 2: apply ONLY after the new production site is deployed and verified.
-- Denies direct browser reads and writes to legacy contact messages, preserving every other prefix.
begin;
create policy contact_legacy_server_only on public.kv_store
  as restrictive for all to anon, authenticated
  using (key not like 'contactmsg:%' and key not like 'secret:contactmsg:%' and key not like 'secret:contact-blocklist')
  with check (key not like 'contactmsg:%' and key not like 'secret:contactmsg:%' and key not like 'secret:contact-blocklist');
commit;
-- Roll back phase 2 if necessary: DROP POLICY contact_legacy_server_only ON public.kv_store;
