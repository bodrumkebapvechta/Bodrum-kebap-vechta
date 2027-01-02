import {test} from 'node:test'
import assert from 'node:assert/strict'
import {menuReply} from './MenuAI.js'
import {classify,words,redact} from './AssistantLogic.js'
import {handleContact} from './api/_lib/contact.js'
import {signToken} from './api/_lib/staff.js'
const item={name:'Pizza Margherita',catKey:'pizza',number:'24',priceSmall:7,priceLarge:10,alg:'a,i'}
const menu={items:[item,{...item,name:'Pizza Test',number:'26',soldOut:true}],legend:{a:{de:'Gluten'},i:{de:'Milch'}}}
test('all eight languages support both menu shortcuts',()=>{
 for(const lang of ['de','tr','en','pl','sq','nl','ro','ku']){
  assert.equal(menuReply(words(lang)[0],lang,menu)?.intent,'budget',lang)
  assert.equal(menuReply(words(lang)[1],lang,menu)?.intent,'allergen',lang)
 }
})
test('budget, portions, sold out and size',()=>{
 const t=menuReply('Pizza für 2 Personen bis 14 €','de',menu).text
 assert.match(t,/Margherita/);assert.doesNotMatch(t,/Test|28 cm/)
 assert.doesNotMatch(menuReply('Pizza unter 7 €','de',menu).text,/Margherita/)
})
test('only menu labels and no invented guarantees',()=>{
 assert.match(menuReply('Allergene 24','de',menu).text,/Milch/)
 assert.ok(menuReply('glutenfrei?','de',menu).unresolved)
 assert.ok(menuReply('allergens #24','en',{...menu,items:[{...item,desc:'Ei',alg:'a'}]}).unresolved)
})
test('complaints and masking',()=>{
 assert.equal(classify('Mein Essen war kalt'),'quality')
 assert.equal(classify('Pizza eksik'),'missing')
 assert.equal(classify('Kalte Getränke?'),'question')
 assert.equal(redact('BK-4556 x@y.de 0161 1234567'),'… … …')
})
test('private queue lifecycle with isolated database stub',async t=>{
 const old=global.fetch,env={...process.env}
 t.after(()=>{global.fetch=old;process.env=env})
 const req={headers:{'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1'}}
 const call=async(contact,p={})=>handleContact(req,{contact,...p})
 process.env.VERCEL_ENV='preview'
 process.env.SUPABASE_SERVICE_ROLE_KEY='dummy'
 let saved
 global.fetch=async (url,options={})=>{
   if(url.includes('contact_reserve_slot'))return Response.json(true)
   if(options.method==='POST'){saved=JSON.parse(options.body);return Response.json({})}
   if(options.method==='DELETE')return Response.json([saved])
   return Response.json(url.includes('assistant')?[saved]:[])
 }
 assert.equal((await call('assistantCreate'))[0],403)
 process.env.VERCEL_ENV='production'
 assert.equal((await call('assistantList'))[0],401)
 assert.equal((await call('assistantCreate',{lang:'de',message:'Pizza war kalt BK-1234'}))[0],200)
 assert.equal(saved.value.message,'Pizza war kalt …')
 const token=signToken({r:'staff',exp:Date.now()+60000})
 assert.equal((await call('assistantList',{token}))[1].rows[0].value.category,'quality')
 assert.equal((await call('assistantResolve',{key:'loyalty:BK-1234',token}))[0],400)
 assert.equal((await call('assistantResolve',{key:saved.key,token}))[0],200)
})
