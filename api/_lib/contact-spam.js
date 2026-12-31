// Conservative local scoring: suspicion is not proof; messages remain reviewable.
const SEED_DOMAINS = ['touristoperators.com'];
const LANGS = new Set(['de','en','tr','ro','nl','sq','ku','pl']);
const normal = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/g,'').replace(/\s+/g,' ').trim();
export function validateContact(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const lang = LANGS.has(body.lang) ? body.lang : 'de';
  if (!name || name.length > 100 || /[\r\n\x00-\x1f]/.test(name) ||
      email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      !message || message.length > 4000) return null;
  return { name, email, message, lang };
}
export function normalizeDomain(s) {
  const d = normal(s).replace(/^@/,'').replace(/\.$/,'');
  return /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?\.[a-z]{2,63}$/.test(d) && !d.includes('..') ? d : '';
}
export function classifyContact({ email = '', message = '', website = '' }, blocklist = []) {
  const text = normal(message);
  const domain = normal(email).split('@').pop();
  const reasons = [];
  let score = 0;
  const add = (condition, points, reason) => { if (condition) { score += points; reasons.push(reason); } };
  add([...SEED_DOMAINS, ...blocklist].filter(Boolean).some(d => domain === d || domain.endsWith('.' + d)), 8, 'Blockierte Absender-Domain');
  add(!!String(website || '').trim(), 8, 'Automatisches Formularfeld ausgefüllt');
  add(/\b(add|list|feature|include)\b.{0,55}\b(business|website|restaurant|catalog(?:ue)?|directory|platform|your)\b|\b(catalogue|directory|listing|branchenbuch|firmenverzeichnis|eintragen|işletmenizi ekle)\b/i.test(text), 3, 'Verzeichnis-/Eintragungsangebot');
  add(/\b(no commission|no cost|costs nothing|free listing|kostenlos(?:e[nrms]?)? (?:eintrag|angebot)|keine provision|ücretsiz kayıt|komisyon yok)\b/i.test(text), 2, 'Typisches Werbeversprechen');
  add(/\b(reply|send|respond|schicken|antworten|senden|yanıtla)\b.{0,40}\b(yes|ja|evet)\b/i.test(text), 3, 'Aufforderung zur Bestätigung');
  add(/\b(backlinks?|seo services?|rank (?:higher|on google)|google ranking|link building|guest posts?|web design services?|website redesign|suchmaschinenoptimierung|seitenoptimierung)\b/i.test(text), 4, 'SEO-/Marketing-Angebot');
  add(/\b(unsubscribe|not interested|if you say no|if you're not interested|kein interesse|abbestellen|istemiyorsanız)\b/i.test(text), 2, 'Serienwerbung');
  const links = text.match(/(?:https?:\/\/|www\.)[^\s<]+|\b[a-z0-9-]+\.(?:com|net|org|info|biz|io|de)\b/g) || [];
  add(links.length >= 3, 2, 'Mehrere Webadressen');
  add(links.length >= 7, 3, 'Ungewöhnlich viele Webadressen');
  add(/\b(crypto investment|guaranteed profit|verify your account|password reset|seed phrase|kontosperrung|passwort bestätigen)\b/i.test(text), 4, 'Möglicher Betrugsinhalt');
  return { status: score >= 6 ? 'spam' : 'inbox', score, reasons };
}
