import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { SUPABASE_URL, verifyToken } from './staff.js';

const codeRE = /^BK-[A-Z0-9]{4}$/;
const fail = (error='invalid') => [{disabled:503,limited:429,failed:503,bound:409}[error] || 400,{ok:false,error}];
const digest = (...values) => createHmac('sha256',process.env.RECOVERY_SECRET)
  .update(JSON.stringify(['bk-card-v1',...values])).digest('hex');
const digits = n => String(randomInt(10**n)).padStart(n,'0');
const cap = (key,id,count,seconds) => ({id:key+':'+digest('limit',key,id),cap:count,seconds});

function configured() {
  const e=process.env;
  return (e.VERCEL_ENV ? e.VERCEL_ENV==='production' : e.CONTACT_PRODUCTION_ENABLED==='1')
    && !!e.RESEND_API_KEY && !!e.RECOVERY_FROM && e.RECOVERY_SECRET?.length>=32 && !!e.SUPABASE_SERVICE_ROLE_KEY;
}
async function rpc(p) {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/bk_card_recovery',{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({p}),signal:AbortSignal.timeout(4500)
  });
  if(!r.ok) throw new Error('RPC failed');
  return r.json();
}

async function notify(email,otp,bind) {
  const purpose=bind?'deine E-Mail-Adresse mit deiner Stempelkarte zu verbinden':'deine Stempelkarte wiederzufinden';
  const r=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({
      from:process.env.RECOVERY_FROM,to:[email],subject:'Bodrum Kebap Vechta · Stempelkarte',
      text:'Dein Bestätigungscode, um '+purpose+': '+otp+'\n\nEr ist 10 Minuten gültig. Gib ihn nur auf www.bodrumkebapvechta.de ein. Teile ihn mit niemandem. Falls du die Anfrage nicht gestellt hast, ignoriere diese E-Mail.'
    }),signal:AbortSignal.timeout(4500)
  });
  if(!r.ok || !(await r.json()).id) throw new Error('Email failed');
}

// Called from POST /api/staff-write. Always set Cache-Control: no-store there.
// Each approval is issued by authenticated staff after inspecting the physical
// customer's card in person. A referral code alone never authorizes binding.
export async function handleRecovery(req,body) {
  const action=body.recovery;
  if(action==='status'){
    try {return [200,{enabled:!!(configured() && (await rpc({op:'status'})).ok)}];}
    catch {return [200,{enabled:false}];}
  }
  if(!configured()) return fail('disabled');
  try {
    if(!/^application\/json\b/i.test(req.headers?.['content-type']||'')) return fail();
    if(req.headers?.['sec-fetch-site']==='cross-site') return fail();
    const ip=String(req.headers?.['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    const {code,challenge,otp,activation,mode}=body;
    if(action==='approve'){
      if(typeof code!=='string'||!codeRE.test(code)||!(await verifyToken(body.staffToken))) return fail();
      const ticket=digits(8);
      const result=await rpc({op:'approve',code,approval:digest('approve',code,ticket),limits:[cap('staff',ip,60,600)]});
      return result.ok?[200,{ok:true,activation:ticket}]:fail(result.error);
    }
    if(action==='verify'){
      if(typeof challenge!=='string'||!/^[a-f0-9]{48}$/.test(challenge)||typeof otp!=='string'||!/^\d{6}$/.test(otp)) return fail();
      const result=await rpc({op:'verify',challenge,proof:digest('otp',challenge,otp),limits:[cap('check',ip,40,600)]});
      return result.ok && codeRE.test(result.code)?[200,{ok:true,code:result.code}]:fail(result.error);
    }
    if(action!=='start'||!['bind','recover'].includes(mode)||typeof body.email!=='string') return fail();
    const email=body.email.trim().toLowerCase();
    if(email.length>254||email.split('@')[0].length>64||email.includes('..')||
       !/^[a-z0-9_+%-][a-z0-9_.+%-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}$/.test(email)) return fail();
    const mailbox=digest('mail',email);
    const id=randomBytes(24).toString('hex'), secret=digits(6);
    const params={op:mode,mailbox,challenge:id,proof:digest('otp',id,secret),
      limits:[cap('a-ip',ip,16,600),cap('b-minute',mailbox,1,60),cap('c-email',mailbox,5,3600),cap('d-global','all',80,3600)]};
    if(mode==='bind'){
      if(typeof code!=='string'||!codeRE.test(code)||typeof activation!=='string'||!/^\d{8}$/.test(activation)) return fail();
      params.code=code;
      params.approval=digest('approve',code,activation);
    }
    const result=await rpc(params);
    if(!result.ok) return fail(result.error);
    // Identical message and response for linked and unlinked addresses. Proof
    // of access to the inbox is required before revealing any match.
    await notify(email,secret,mode==='bind');
    return [200,{ok:true,challenge:id}];
  } catch {return fail('failed');}
}
