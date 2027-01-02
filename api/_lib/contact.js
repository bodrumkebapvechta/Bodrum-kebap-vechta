// Contact operations behind the existing /api/staff-write route (Vercel Hobby function limit).
import crypto from 'node:crypto';
import { isIP } from 'node:net';
import { SUPABASE_URL, kvSet, kvGet, kvList, kvDelete, verifyToken } from './staff.js';
import { classifyContact, validateContact, normalizeDomain } from './contact-spam.js';
import { classify, redact } from '../../AssistantLogic.js';

const PREFIX = 'secret:contactmsg:';
const BLOCKLIST = 'secret:contact-blocklist';
const KEY_RE = /^(secret:)?contactmsg:[0-9]{10,16}-[a-zA-Z0-9-]{4,36}$/;
const LIVE = () => process.env.VERCEL_ENV === 'production' || (!process.env.VERCEL_ENV && process.env.CONTACT_PRODUCTION_ENABLED === '1');
const uuid = () => crypto.randomUUID();
const serverHeaders = () => {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('Missing DB configuration');
  return { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
};
const rpc = async (name, data) => {
  const res = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {method:'POST', headers:serverHeaders(), body:JSON.stringify(data), signal:AbortSignal.timeout(6000)});
  if (!res.ok) throw new Error('Contact database unavailable');
  // PostgREST void RPCs may respond 204 with no representation.
  if (name === 'contact_cleanup') return null;
  const result = await res.json();
  if (name === 'contact_reserve_slot' && typeof result !== 'boolean') throw new Error('Invalid rate limit response');
  return result;
};
const hash = (s) => crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(s).digest('hex');
const getBlocks = async () => { const x = await kvGet(BLOCKLIST); return Array.isArray(x) ? x.filter(d => normalizeDomain(d) === d).slice(0,200) : []; };
const header = (req,k) => String(req.headers?.[k] || '');
const allowedOrigin = (req) => !header(req,'origin') || ['https://www.bodrumkebapvechta.de','https://bodrumkebapvechta.de'].includes(header(req,'origin'));

async function reserve(req, item, scope = 'contact') {
  // Vercel overwrites this header; never accept an arbitrary client-supplied rate key.
  const ip = header(req, 'x-vercel-forwarded-for').split(',')[0].trim();
  if (!isIP(ip)) throw new Error('No trusted client address');
  const fingerprint = hash(scope + '-text:' + item.message.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim());
  const client = hash(scope + '-client:' + ip);
  return await rpc('contact_reserve_slot', { client_hash:client, message_hash:fingerprint });
}
async function verifyCaptcha(token) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const site = process.env.VITE_TURNSTILE_SITE_KEY;
  if (!secret && !site) return true; // optional, rule scoring + rate limiting still enforced
  if (!secret || !site) throw new Error('Incomplete Turnstile configuration');
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method:'POST', headers:{'Content-Type':'application/json'}, 
    body:JSON.stringify({secret,response:token}), signal:AbortSignal.timeout(5000)
  });
  if (!r.ok) throw new Error('Verification unavailable');
  const data = await r.json();
  return data.success === true && data.action === 'contact' &&
    ['www.bodrumkebapvechta.de','bodrumkebapvechta.de'].includes(data.hostname);
}
async function translate(item) {
  if (item.lang === 'de' || item.message.length > 500) return item.message;
  try {
    const r = await fetch('https://api.mymemory.translated.net/get?' + new URLSearchParams({q:item.message,langpair:item.lang+'|de'}), {signal:AbortSignal.timeout(3500)});
    const d = await r.json();
    if (d.responseStatus === 200 && typeof d.responseData?.translatedText === 'string') return d.responseData.translatedText;
  } catch {}
  return item.message;
}
async function notify(item) {
  const tasks = [];
  const access = process.env.WEB3FORMS_ACCESS_KEY;
  if (access) {
    tasks.push(fetch('https://api.web3forms.com/submit', {
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(5000),
      body:JSON.stringify({access_key:access,subject:'Neue Nachricht von der Website',from_name:'Bodrum Kebap Website',
        name:item.name,...(item.email?{email:item.email}:{}),message:item.messageDe,
        original_language:item.lang,original_message:item.lang!=='de'?item.message:undefined})
    }).then(r => {if (!r.ok) throw new Error('email');}));
  }
  const key = process.env.ONESIGNAL_REST_API_KEY;
  if (key) {
    tasks.push(fetch('https://api.onesignal.com/notifications', {
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Key '+key},signal:AbortSignal.timeout(5000),
      body:JSON.stringify({app_id:'e2d12bd5-0cd9-4bf7-9ad9-8d3dd258f16f',headings:{en:'Neue Nachricht',de:'Neue Nachricht'},
        contents:{en:'Neue Kundenanfrage im Personal-Bereich.',de:'Neue Kundenanfrage im Personal-Bereich.'},
        url:'https://www.bodrumkebapvechta.de/?personal',filters:[{field:'tag',key:'owner',relation:'=',value:'true'}]})
    }).then(r => {if (!r.ok) throw new Error('push');}));
  }
  const results = await Promise.allSettled(tasks);
  if (!access || !key || results.some(r => r.status === 'rejected')) console.warn('[contact] notification unavailable; message retained');
}
const TICKETS = 'secret:assistant:';
const TICKET_KEY = /^secret:assistant:\d{13}-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const TICKET_TTL = 7 * 86400000;
const TICKET_TYPES = new Set(['question','quality','missing','delay','service','billing','other']);
async function purgeTickets() {
  const filter = new URLSearchParams({
    key:'like.' + TICKETS + '*',
    updated_at:'lt.' + new Date(Date.now() - TICKET_TTL).toISOString()
  });
  const result = await fetch(SUPABASE_URL + '/rest/v1/kv_store?' + filter, {
    method:'DELETE', headers:serverHeaders(), signal:AbortSignal.timeout(6000)
  });
  if (!result.ok) throw new Error('Queue cleanup failed');
}
export async function cleanupContacts() {
  if (LIVE()) await Promise.all([rpc('contact_cleanup', {}), purgeTickets()]);
}

// Explicit guest handoff only. Never invoke the contact form's translation,
// mail, push or blocklist integrations for these short-lived staff tickets.
async function assistantTicket(req, body) {
  if (!/^application\/json\b/i.test(header(req,'content-type')) ||
      header(req,'sec-fetch-site') === 'cross-site') return [403,{error:'Ungültige Anfrage'}];
  if (body.contact === 'assistantCreate') {
    if (typeof body.message !== 'string' || body.message.length > 500 || !STORED_LANGS.has(body.lang))
      return [400,{error:'Ungültige Eingabe'}];
    const message = redact(body.message.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')).trim().slice(0,500);
    if (!/[\p{L}\p{N}]/u.test(message)) return [400,{error:'Ungültige Eingabe'}];
    if (!await reserve(req,{message},'assistant')) return [429,{error:'Bitte später erneut versuchen.'}];
    const category = classify(message);
    const ticket = {message,lang:body.lang,ts:Date.now(),category:TICKET_TYPES.has(category)?category:'question'};
    if (!await kvSet(TICKETS + ticket.ts + '-' + uuid(),ticket)) return [503,{error:'Speichern fehlgeschlagen'}];
    return [200,{ok:true}];
  }
  if (!await verifyToken(body.token)) return [401,{error:'Nicht angemeldet'}];
  if (body.contact === 'assistantResolve') {
    if (typeof body.key !== 'string' || !TICKET_KEY.test(body.key)) return [400,{error:'Ungültige Auswahl'}];
    if (!await kvDelete(body.key)) return [409,{error:'Bitte Liste aktualisieren.'}];
    return [200,{ok:true}];
  }
  const rows = [];
  for (const {key,value} of await kvList(TICKETS,200)) {
    if (!TICKET_KEY.test(key) || !value || !Number.isSafeInteger(value.ts) ||
        value.ts <= Date.now()-TICKET_TTL || value.ts > Date.now() ||
        !STORED_LANGS.has(value.lang) || !TICKET_TYPES.has(value.category) ||
        typeof value.message !== 'string' || value.message.length > 500) continue;
    const {ts,lang,category,message} = value;
    rows.push({key,value:{ts,lang,category,message}});
  }
  return [200,{rows}];
}
function publicRow(row, blocks) {
  const v = sanitizeStoredContact(row.value);
  if (!v) return null;
  // Old rows were client-writable, so never trust their classification.
  const scored = classifyContact(v, blocks);
  const privateRow = row.key.startsWith(PREFIX);
  const status = privateRow && (row.value.status === 'spam' || row.value.status === 'inbox') ? row.value.status : scored.status;
  return {key:row.key, value:{...v,status,reasons:privateRow && Array.isArray(row.value.reasons) ? reasonStrings(row.value.reasons) : scored.reasons}};
}
const todayBerlin = () => rowDay(Date.now());
const rowDay = (ts) => {
  if (!Number.isFinite(ts) || !Number.isFinite(new Date(ts).getTime())) return '';
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ts));
};
const STORED_LANGS = new Set(['de','en','tr','ro','nl','sq','ku','pl']);
const reasonStrings = (value) => Array.isArray(value) ? value.filter(r=>typeof r==='string').slice(0,20).map(r=>r.slice(0,300)) : [];
function sanitizeStoredContact(value) {
  // Legacy public rows can hold arbitrary JSON. Keep valid customer text,
  // but do not pass attacker-controlled objects or dates to React/Intl.
  if (!value || typeof value !== 'object' || Array.isArray(value) || !rowDay(value.ts) ||
      typeof value.message !== 'string' || !value.message.trim()) return null;
  return {
    name:typeof value.name==='string' && value.name.trim()?value.name:'Unbekannt (Altbestand)',
    email:typeof value.email==='string'?value.email:'',
    message:value.message,
    messageDe:typeof value.messageDe==='string' && value.messageDe.trim()?value.messageDe:value.message,
    lang:STORED_LANGS.has(value.lang)?value.lang:'de',
    ts:value.ts
  };
}
export async function handleContact(req, body) {
  try {
    // All non-production traffic is synthetic. No secrets, DB calls or notifications.
    if (!LIVE()) {
      if (body.contact !== 'demo') return [403,{error:'Testumgebung – keine echten Nachrichten senden'}];
      const item = validateContact(body);
      if (!item) return [400,{error:'Ungültige Eingabe'}];
      const blocklist = Array.isArray(body.blocklist) ? body.blocklist.slice(0,200).map(normalizeDomain).filter(Boolean) : [];
      return [200,{result:classifyContact({...item,website:body.website},blocklist)}];
    }
    if (!allowedOrigin(req)) return [403,{error:'Origin nicht erlaubt'}];
    if (['assistantCreate','assistantList','assistantResolve'].includes(body.contact))
      return await assistantTicket(req,body);
    if (body.contact === 'create') {
      const item = validateContact(body);
      if (!item) return [400,{error:'Ungültige Eingabe'}];
      if (!await reserve(req,item)) return [429,{error:'Zu viele Anfragen. Bitte später erneut versuchen.'}];
      if (!await verifyCaptcha(body.captcha)) return [403,{error:'Sicherheitsprüfung fehlgeschlagen'}];
      const blocks = await getBlocks();
      const scored = classifyContact({...item,website:body.website},blocks);
      const messageDe = scored.status === 'inbox' ? await translate(item) : item.message;
      const record = {...item,messageDe,ts:Date.now(),read:false,...scored};
      if (!await kvSet(PREFIX+record.ts+'-'+uuid(), record)) return [503,{error:'Speichern fehlgeschlagen'}];
      if (scored.status === 'inbox') await notify(record);
      return [200,{ok:true}]; // never reveal classification to a sender
    }
    if (!await verifyToken(body.token)) return [401,{error:'Nicht angemeldet'}];
    const blocks = await getBlocks();
    if (body.contact === 'list') {
      const [old, recent] = await Promise.all([kvList('contactmsg:',200),kvList(PREFIX,200)]);
      const merged = new Map([...old,...recent]
        .filter(r=>r && typeof r.key==='string' && KEY_RE.test(r.key) && sanitizeStoredContact(r.value))
        .map(r=>[r.key.replace(/^secret:/,''),r]));
      const day = todayBerlin();
      const rows = [...merged.values()].filter(r=>rowDay(r.value.ts) === day)
        .map(r=>publicRow(r,blocks)).filter(Boolean).sort((a,b)=>b.value.ts-a.value.ts);
      return [200,{rows,blocklist:blocks}];
    }
    if (body.contact === 'block' || body.contact === 'unblock') {
      const domain = normalizeDomain(body.domain);
      if (!domain) return [400,{error:'Ungültige Domain'}];
      const updated = body.contact === 'block' ? [...new Set([...blocks,domain])] : blocks.filter(d=>d!==domain);
      if (updated.length > 200) return [400,{error:'Blockliste voll'}];
      if (!await kvSet(BLOCKLIST,updated)) return [503,{error:'Speichern fehlgeschlagen'}];
      return [200,{ok:true,blocklist:updated}];
    }
    if (body.contact === 'review') {
      if (typeof body.key !== 'string' || !KEY_RE.test(body.key) || !['inbox','spam'].includes(body.status)) return [400,{error:'Ungültige Auswahl'}];
      // For a legacy public record keep authoritative decision in a private override.
      const existing = await kvGet(body.key);
      const safe = sanitizeStoredContact(existing);
      if (!safe || rowDay(safe.ts)!==todayBerlin()) return [404,{error:'Nachricht nicht gefunden'}];
      const key = body.key.startsWith(PREFIX)? body.key : 'secret:'+body.key;
      const decision = classifyContact(safe,blocks);
      if (body.key.startsWith(PREFIX) && Array.isArray(existing.reasons)) {
        decision.reasons = reasonStrings(existing.reasons);
        if (typeof existing.score === 'number' && Number.isFinite(existing.score)) decision.score = existing.score;
      }
      if (!await kvSet(key,{...safe,...decision,status:body.status,read:existing.read===true,reviewed:true})) return [503,{error:'Speichern fehlgeschlagen'}];
      return [200,{ok:true}];
    }
    return [400,{error:'Unbekannte Aktion'}];
  } catch {
    // Never log message, address, email, request body or security keys.
    console.error('[contact] operation failed');
    return [503,{error:'Nachrichtenservice vorübergehend nicht verfügbar'}];
  }
}
