# Contact spam protection — deployment checklist

This branch is for review only. The existing production database and live site are unchanged.
The protected Vercel Preview route `/?spam-preview=1` runs the real scoring code on sample messages and browser-memory-only demo rows. Preview API refuses actual creation, reading, review, and blocklist changes. Do not use any other existing preview features with real data; the old app has shared production integrations.

## What changes
- Server-side validation, conservative multilingual rules, honeypot, a seed spam domain, staff-managed domain list, inbox/spam tabs, manual review. No paid AI or outside spam classifier.
- New messages are in the existing server-only `secret:contactmsg:` prefix. Staff token required to read or review. Legacy messages are scored at read time and private overrides supersede those rows. No spam deletion based on score.
- Real messages retain Web3Forms email, owner-only push (without customer text), and existing MyMemory translation for messages up to 500 characters. Longer texts retain original. Spam is stored without translation/email/push.
- Rate limit: 8 per verified Vercel client address per 10-minute fixed window; 3 identical normalized messages per client per window. Rejected requests receive an error; no silent success. HMAC identifiers only, purged daily. NAT/shared addresses may share limits.
- Existing next-day retention applies equally to both folders. Scheduled cleanup piggybacks on the existing authenticated daily cron. 
- External Turnstile supported, optional until real site/secret keys are set. No test keys in production. Server validates action and official host.

## Production activation (requires approval)
1. Confirm Vercel automatic system env vars expose VERCEL_ENV or set CONTACT_PRODUCTION_ENABLED=1 in Production only. Configure WEB3FORMS_ACCESS_KEY, SUPABASE_SERVICE_ROLE_KEY, ONESIGNAL_REST_API_KEY, CRON_SECRET in Production only; rotate/restrict public historic Web3Forms key at provider. Keep secrets out of public GitHub. Test notifications in a controlled environment. Optional Turnstile: VITE_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY using managed account widget for both custom domains; update privacy notice before enabling.
2. Run `docs/contact-rate-and-retention.sql` on correct production Supabase project; no destructive DDL. Verify RPC with synthetic HMACs in transaction or staging DB. Confirm service_role alone has execute permission.
3. Deploy approved change to production. Verify legitimate contact delivery, spam quarantine, staff authentication, rate limiting, and notifications with explicit test messages. Confirm cron secret configured and cleanup works.
4. Only after frontend/server works, apply `docs/contact-legacy-lockdown.sql`, verify browser roles cannot read/write contact keys and old unrelated operations still work. Rollback: drop this one restrictive policy BEFORE rolling back production frontend. Existing legacy public writes can bypass the filter until this final step.
5. Verify the updated language versions of the contact privacy note and next-day cleanup. Update the notice again before enabling a third-party bot check. No change to retention promised to visitors.
6. Review existing separate owner push endpoint, which accepts anonymous owner-only notifications, and provider-side restrictions on old Web3Forms access key. These are unrelated routes and intentionally not changed here.

Unit tests: `node --test tests/contact.test.js`. Preview is not a live security audit and does not exercise production DB or live providers.
