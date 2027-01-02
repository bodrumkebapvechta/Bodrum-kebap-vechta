import React,{useEffect,useState} from 'react'
import {categories,redact,words} from './AssistantLogic.js'

const btn={padding:'9px 13px',borderRadius:18,background:'#17452f',color:'white',fontSize:13,fontWeight:700}
export function Forward({question,lang,api}){
 const t=words(lang),[draft,edit]=useState(redact(question)),[status,set]=useState('idle')
 const send=async()=>{
  if(status==='busy')return
  set('busy')
  try{const response=await api('assistantCreate',{lang,message:redact(draft)})
    set(response.ok?'sent':'error')
  }catch{set('error')}
 }
 return <div style={{maxWidth:'95%',fontSize:13,lineHeight:1.45,marginTop:8,color:'#183d2c'}}>
 {status==='sent'?<strong role="status">✓ {t[6]}</strong>:<>
 <p>{t[5]}</p>
 <textarea aria-label={t[10]} value={draft} maxLength={500} disabled={status==='busy'} onChange={e=>edit(e.target.value)} onBlur={()=>edit(redact(draft))} rows={2} style={{width:'100%',display:'block',border:'1px solid #d4ccbc',background:'white',borderRadius:12,padding:8,fontSize:16,margin:'7px 0'}}/>
 <button style={btn} disabled={status==='busy'||!/[\p{L}\p{N}]/u.test(redact(draft))} onClick={send}>{status==='busy'?'…':t[4]}</button>
 <a href="tel:+4944419516104" style={{padding:10,fontWeight:700}}>{t[8]}</a>
 {status==='error'&&<p role="alert">{t[7]}</p>}</>}
 </div>
}
export function TeamInbox({api,previewRows}){
 const [rows,update]=useState([]),[filter,select]=useState('all'),[busy,wait]=useState(false),[error,fail]=useState(false)
 const refresh=async key=>{
   wait(true);fail(false)
   try{
    if(key)await api('assistantResolve',{key},true)
    if(!previewRows)update((await api('assistantList',{},true)).rows)
   }catch{fail(true)}finally{wait(false)}
 }
 useEffect(()=>{if(!previewRows)refresh()},[])
 const items=previewRows||rows
 return <section style={{padding:16,background:'white',color:'#163a29',margin:'12px 0',borderRadius:20,fontSize:14}}>
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong>KI-Assistent · {items.length} offen</strong>
 {!previewRows&&<button disabled={busy} onClick={()=>refresh()} style={btn}>Aktualisieren</button>}</div>
 <div style={{display:'flex',flexWrap:'wrap',gap:6,margin:'12px 0'}}>
 {Object.entries({all:'Alle',question:'Fragen',complaint:'Beschwerden'}).map(([k,v])=><button key={k} aria-pressed={filter===k} onClick={()=>select(k)} style={filter===k?btn:{...btn,background:'#f7f3eb',color:'#163a29'}}>{v}</button>)}</div>
 {error&&<p role="alert">Aktion fehlgeschlagen. Bitte erneut versuchen.</p>}
 {busy&&<p>Wird geladen …</p>}
 {items.filter(({value:v})=>filter==='all'||(filter==='question')===(v.category==='question')).map(({key,value:v})=>
 <article key={key} style={{padding:'12px 0',borderTop:'1px solid #eae5da'}}>
 <strong style={{color:'#a4410b'}}>{categories[v.category]}</strong> · {v.lang.toUpperCase()} · {new Date(v.ts).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'})}
 <p style={{overflowWrap:'anywhere',margin:'8px 0'}}>{v.message}</p>
 <button disabled={busy} style={btn} onClick={()=>{if(window.confirm('Erledigten Eintrag löschen?'))refresh(key)}}>Erledigt</button>
 </article>)}
 </section>
}
