import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRecovery } from '../api/_lib/card-recovery.js';
import { signToken } from '../api/_lib/staff.js';

const req={headers:{'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1'}};
const call=body=>handleRecovery(req,body);
const email='user@example.test', code='BK-193X';
const config={ SUPABASE_SERVICE_ROLE_KEY:'fake', RECOVERY_SECRET:'0'.repeat(64), RECOVERY_FROM:'shop@example.test', RESEND_API_KEY:'fake', VERCEL_ENV:'production' };
function setup(t,respond=()=>({ok:true})){
  const prev={...process.env};
  Object.assign(process.env,config);
  const sent=[], rpc=[];
  const old=globalThis.fetch;
  globalThis.fetch=async (url,options)=>{
    if(url.includes('/kv_store?')) return Response.json([]);
    const body=JSON.parse(options.body);
    if(url==='https://api.resend.com/emails'){sent.push(body);return Response.json({id:'msg'});}
    assert.ok(url.endsWith('/rpc/bk_card_recovery'));
    rpc.push(body.p);
    return Response.json(respond(body.p));
  };
  t.after(()=>{globalThis.fetch=old;for(const k of Object.keys(config)) {
    if(prev[k]===undefined)delete process.env[k]; else process.env[k]=prev[k];
  }});
  return {sent,rpc};
}

test('disabled in preview or without secrets, no network',async t=>{
  const {sent,rpc}=setup(t);
  process.env.VERCEL_ENV='preview';
  assert.deepEqual(await call({recovery:'status'}),[200,{enabled:false}]);
  assert.equal((await call({recovery:'start',mode:'recover',email}))[0],503);
  process.env.VERCEL_ENV='production';
  delete process.env.RECOVERY_SECRET;
  assert.equal((await call({recovery:'start',mode:'recover',email}))[0],503);
  assert.deepEqual([sent.length,rpc.length],[0,0]);
});

test('missing approval, malformed email or forged staff request never sends',async t=>{
  const {sent,rpc}=setup(t);
  for(const body of [{recovery:'approve',code,staffToken:'fake'}, {recovery:'start',mode:'bind',code,email},
     {recovery:'start',mode:'recover',email:'bad\r\n'+email}]){
    assert.equal((await call(body))[0],400);
  }
  assert.deepEqual([sent.length,rpc.length],[0,0]);
});

test('approval, OTP and identity protected in transit to database',async t=>{
  const {sent,rpc}=setup(t,p=>p.op==='verify'?{ok:true,code}:{ok:true});
  const staffToken=signToken({r:'staff',exp:Date.now()+60000});
  const [,grant]=await call({recovery:'approve',code,staffToken});
  assert.match(grant.activation,/^\d{8}$/);
  const [,start]=await call({recovery:'start',mode:'bind',code,email,activation:grant.activation});
  assert.match(start.challenge,/^[a-f0-9]{48}$/);
  assert.deepEqual(Object.keys(start).sort(),['challenge','ok']);
  assert.deepEqual(sent[0].to,[email]);
  assert.ok(!sent[0].text.includes(code));
  const otp=sent[0].text.match(/\b\d{6}\b/)[0];
  const result=await call({recovery:'verify',challenge:start.challenge,otp});
  assert.deepEqual(result,[200,{ok:true,code}]);
  assert.equal(rpc[0].approval,rpc[1].approval);
  assert.equal(rpc[1].proof,rpc[2].proof);
  assert.match(rpc[1].proof,/^[a-f0-9]{64}$/);
  assert.match(rpc[1].mailbox,/^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(rpc).includes(email));
  assert.ok(!JSON.stringify(rpc).includes('192.0.2.1'));
});

test('recovery requires server verification; limits block sending',async t=>{
  const {sent}=setup(t,p=>p.op==='verify'?{error:'invalid'}:{error:'limited'});
  assert.equal((await call({recovery:'start',mode:'recover',email}))[0],429);
  assert.deepEqual(await call({recovery:'verify',challenge:'1'.repeat(48),otp:'123456'}),[400,{ok:false,error:'invalid'}]);
  assert.equal(sent.length,0);
});
