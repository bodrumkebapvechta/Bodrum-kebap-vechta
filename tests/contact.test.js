import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyContact, validateContact, normalizeDomain } from '../api/_lib/contact-spam.js';
import { handleContact, cleanupContacts } from '../api/_lib/contact.js';
import { signToken } from '../api/_lib/staff.js';
const score = (message,email='a@example.org',website='')=>classifyContact({message,email,website});
test('directory solicitation quarantined',()=>assert.equal(score('We would like to list your restaurant in our directory. There is no cost and no commission. Reply yes.').status,'spam'));
test('known domain quarantined',()=>assert.equal(score('Hello','person@touristoperators.com').status,'spam'));
test('ordinary restaurant messages in three languages',()=>{
 for (const msg of ['Hallo! Habt ihr heute geöffnet? Ich möchte 2 Pizzen abholen.', 'Can I book a table for four? We are tourists.', 'Merhaba, yarın açık mısınız? Menü ve fiyatlarınızı öğrenmek istiyorum.']) assert.equal(score(msg).status,'inbox');
});
test('a single website mention is not spam',()=>assert.equal(score('Your website example.org has old opening hours.').status,'inbox'));
test('honeypot quarantined, editable domain list observed',()=>{
 assert.equal(score('Hello','a@example.org','filled').status,'spam');
 assert.equal(classifyContact({email:'a@sub.example.org',message:'hello'},['example.org']).status,'spam');
 assert.equal(classifyContact({email:'a@notexample.org',message:'hello'},['example.org']).status,'inbox');
});
test('invalid input rejected, optional email accepted',()=>{
 assert.equal(validateContact({name:'X',message:'hello',email:'bad'}),null);
 assert.equal(validateContact({name:'X',message:'x'.repeat(4001)}),null);
 assert.ok(validateContact({name:'X',message:'hi',email:''}));
 assert.equal(normalizeDomain(' @EXAMPLE.org '),'example.org');
});
test('preview is isolated from live operations and accepts demo only',async()=>{
 const old=process.env.VERCEL_ENV; const oldMarker=process.env.CONTACT_PRODUCTION_ENABLED;process.env.VERCEL_ENV='preview';delete process.env.CONTACT_PRODUCTION_ENABLED;
 const original=globalThis.fetch; globalThis.fetch=()=>{throw new Error('preview must not fetch');};
 try {
  for(const action of ['create','list','review','block','unblock']) assert.equal((await handleContact({}, {contact:action}))[0],403);
  const [http,res]=await handleContact({}, {contact:'demo',name:'test',email:'hi@example.org',message:'reply yes to list your business in a directory, no cost'});
  assert.equal(http,200);assert.equal(res.result.status,'spam');
 } finally {globalThis.fetch=original;if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;if(oldMarker===undefined)delete process.env.CONTACT_PRODUCTION_ENABLED;else process.env.CONTACT_PRODUCTION_ENABLED=oldMarker;}
});

const contactRequest={headers:{origin:'https://www.bodrumkebapvechta.de','x-vercel-forwarded-for':'203.0.113.15'}};
const goodMessage={contact:'create',name:'Test',email:'person@example.org',lang:'de',message:'Kann ich morgen bei euch Pizza abholen?'};
async function mockProduction(fn, {vercel='production',marker,rate=true,rows=[]}={}) {
  const keys=['VERCEL_ENV','CONTACT_PRODUCTION_ENABLED','SUPABASE_SERVICE_ROLE_KEY','WEB3FORMS_ACCESS_KEY','ONESIGNAL_REST_API_KEY','TURNSTILE_SECRET_KEY','VITE_TURNSTILE_SITE_KEY'];
  const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
  const oldFetch=globalThis.fetch;
  const set=(k,v)=>{if(v===undefined || v===null) delete process.env[k];else process.env[k]=v};
  set('VERCEL_ENV',vercel);set('CONTACT_PRODUCTION_ENABLED',marker);
  set('SUPABASE_SERVICE_ROLE_KEY','mock-service-secret');set('WEB3FORMS_ACCESS_KEY','mock-web3-secret');
  set('ONESIGNAL_REST_API_KEY','mock-onesignal-secret');set('TURNSTILE_SECRET_KEY');set('VITE_TURNSTILE_SITE_KEY');
  const db=new Map([['siteconfig:staffSessionEpoch',0], ...rows]);
  const calls=[];
  const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
  globalThis.fetch=async (input,opts={})=>{
    const url=new URL(input);
    const data=opts.body?JSON.parse(opts.body):null;
    calls.push({url,method:opts.method||'GET',data});
    if(url.pathname.endsWith('/rpc/contact_reserve_slot'))return json(rate);
    if(url.pathname.endsWith('/rpc/contact_cleanup'))return new Response(null,{status:204});
    if(url.pathname.endsWith('/kv_store')){
      if(opts.method==='POST'){db.set(data.key,data.value);return new Response(null,{status:201})}
      const selector=url.searchParams.get('key')||'';
      if(selector.startsWith('eq.')){
        const key=selector.slice(3);
        return json(db.has(key)?[{value:db.get(key)}]:[]);
      }
      if(selector.startsWith('like.')){
        const prefix=selector.slice(5,-1);
        return json([...db].filter(([key])=>key.startsWith(prefix)).map(([key,value])=>({key,value})));
      }
    }
    if(url.hostname==='api.web3forms.com'||url.hostname==='api.onesignal.com')return json({success:true});
    throw new Error('Unexpected mocked URL: '+url.pathname);
  };
  try {return await fn({calls,db,token:signToken({r:'staff',exp:Date.now()+60_000,ep:0})})}
  finally{globalThis.fetch=oldFetch;keys.forEach(k=>set(k,old[k]))}
}
test('production valid customer message persists privately, sends only approved notifications',async()=>{
  await mockProduction(async({calls,db})=>{
    const [status,result]=await handleContact(contactRequest,goodMessage);
    assert.equal(status,200);assert.deepEqual(result,{ok:true});
    const rows=[...db].filter(([k])=>k.startsWith('secret:contactmsg:'));
    assert.equal(rows.length,1);assert.equal(rows[0][1].status,'inbox');
    assert.equal(rows[0][1].message,goodMessage.message);
    const rpc=calls.find(c=>c.url.pathname.endsWith('/contact_reserve_slot'));
    assert.match(rpc.data.client_hash,/^[a-f0-9]{64}$/);assert.match(rpc.data.message_hash,/^[a-f0-9]{64}$/);
    assert.equal(JSON.stringify(rpc.data).includes('203.0.113.15'),false);
    assert.equal(JSON.stringify(rpc.data).includes(goodMessage.message),false);
    const web=calls.find(c=>c.url.hostname==='api.web3forms.com');assert.equal(web.data.message,goodMessage.message);
    const push=calls.find(c=>c.url.hostname==='api.onesignal.com');
    assert.equal(push.data.filters[0].value,'true');assert.equal(JSON.stringify(push.data).includes(goodMessage.message),false);
    assert.equal(JSON.stringify(push.data).includes(goodMessage.email),false);
  });
});
test('production quarantines marketing without translation, email or push',async()=>{
  await mockProduction(async({calls,db})=>{
    const input={...goodMessage,lang:'en',message:'We would like to list your restaurant in our directory. There is no cost and no commission. Reply yes.'};
    assert.deepEqual(await handleContact(contactRequest,input),[200,{ok:true}]);
    const row=[...db].find(([k])=>k.startsWith('secret:contactmsg:'));
    assert.equal(row[1].status,'spam');
    for (const host of ['api.web3forms.com','api.onesignal.com','api.mymemory.translated.net']) assert.ok(!calls.some(c=>c.url.hostname===host));
  });
});
test('production rate rejection fails visibly and cannot store a record',async()=>{
  await mockProduction(async({calls,db})=>{
    assert.equal((await handleContact(contactRequest,goodMessage))[0],429);
    assert.equal([...db].filter(([k])=>k.startsWith('secret:contactmsg:')).length,0);
    assert.ok(!calls.some(c=>c.method==='POST'&&c.url.pathname.endsWith('/kv_store')));
  },{rate:false});
});
test('production origin rejection, invalid input and missing staff token never write',async()=>{
  await mockProduction(async({calls})=>{
    assert.equal((await handleContact({headers:{origin:'https://other.example'}},goodMessage))[0],403);
    assert.equal((await handleContact(contactRequest,{...goodMessage,message:''}))[0],400);
    assert.equal((await handleContact(contactRequest,{contact:'list'}))[0],401);
    assert.equal(calls.length,0);
  });
});
test('legacy malformed fields and timestamps are safe, review writes private override only',async()=>{
  const now=Date.now();
  const valid='contactmsg:'+now+'-abcd';
  const corrupt='contactmsg:'+now+'-bad1';
  const stale='contactmsg:'+now+'-old1';
  const legacy={name:{malformed:true},email:[],message:'Normaler Kundenwunsch',messageDe:{x:'bad'},lang:{},ts:now,status:'spam',reasons:[{}],unknown:{secret:'do-not-copy'}};
  await mockProduction(async({db,token})=>{
    const list=()=>handleContact(contactRequest,{contact:'list',token});
    let [status,result]=await list();assert.equal(status,200);assert.equal(result.rows.length,1);
    assert.deepEqual(result.rows[0].value,{name:'Unbekannt (Altbestand)',email:'',message:legacy.message,messageDe:legacy.message,lang:'de',ts:now,status:'inbox',reasons:[]});
    assert.equal((await handleContact(contactRequest,{contact:'review',key:corrupt,status:'spam',token}))[0],404);
    assert.equal((await handleContact(contactRequest,{contact:'review',key:valid,status:'spam',token}))[0],200);
    const override=db.get('secret:'+valid);
    assert.equal(override.status,'spam');assert.equal(override.reviewed,true);assert.equal(override.unknown,undefined);
    assert.equal(db.get(valid).name.malformed,true);
    [status,result]=await list();assert.equal(status,200);assert.equal(result.rows.length,1);assert.equal(result.rows[0].value.status,'spam');
  },{rows:[[valid,legacy],[corrupt,{name:'x',message:'x',ts:1e30}],[stale,{name:'old',message:'old',ts:now-7*86400000}]]});
});
test('staff blocklist is private and can be removed; cleanup succeeds on an empty HTTP 204',async()=>{
  await mockProduction(async({db,token,calls})=>{
    assert.equal((await handleContact(contactRequest,{contact:'block',domain:'EXAMPLE.ORG',token}))[0],200);
    assert.deepEqual(db.get('secret:contact-blocklist'),['example.org']);
    assert.equal((await handleContact(contactRequest,{contact:'unblock',domain:'example.org',token}))[0],200);
    assert.deepEqual(db.get('secret:contact-blocklist'),[]);
    await cleanupContacts();
    assert.ok(calls.some(c=>c.url.pathname.endsWith('/rpc/contact_cleanup')));
  });
});
test('explicit production marker works only if Vercel environment is absent',async()=>{
  await mockProduction(async()=>{
    assert.equal((await handleContact(contactRequest,goodMessage))[0],200);
  },{vercel:null,marker:'1'});
  await mockProduction(async({calls})=>{
    assert.equal((await handleContact(contactRequest,goodMessage))[0],403);
    assert.equal(calls.length,0);
  },{vercel:'preview',marker:'1'});
});
