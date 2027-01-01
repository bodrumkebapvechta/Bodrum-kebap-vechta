import React,{useEffect,useState} from 'react';
import {ArrowLeft, Smartphone, Mail, Store, ShieldCheck} from 'lucide-react';
import {ReadCard,SaveCard} from './Gallery.jsx';

const translations={
de:['Code vergessen?','Karte wiederfinden','Auf diesem Gerät suchen','Öffne die Karte im gleichen Browser wie beim ersten Besuch.','Hier ist kein Code gespeichert. Probiere den alten Browser oder ein Foto deiner Karte.','Per E-Mail wiederherstellen','E-Mail-Wiederherstellung derzeit nicht verfügbar','Hilfe an der Kasse','Zeig uns deine alte Karte oder ein Foto davon. Ohne Nachweis können wir keine Stempel übertragen.','Zurück','Karte per E-Mail absichern','Später','E-Mail-Adresse','Freigabecode von der Kasse (8 Ziffern)','Code anfordern','E-Mail-Code (6 Ziffern)','Bestätigen','Falls die Angaben passen, erhältst du einen Code. Er gilt 10 Minuten.','Code ungültig oder abgelaufen.','Zu viele Versuche. Bitte später erneut versuchen.','Zurzeit nicht erreichbar. Bitte später erneut versuchen.','Deine Karte ist jetzt abgesichert.','Nur für zuvor verknüpfte Adressen.','Lass deine Karte an der Kasse prüfen. Du erhältst dort einen einmaligen Freigabecode.','Freiwillig. Nur zur Kartenrettung, keine Werbung. Zum Versand geht die Adresse an Resend. Wir speichern nur einen Prüfwert.','Diese Karte wurde nicht gefunden.','Dieser Browser kann den Code nicht speichern. Sichere ein Bild der Karte.','Öffne die Kartenhilfe. Dort kannst du nach deinem Code suchen oder ein gespeichertes QR-Bild auswählen.'],
tr:['Kodumu unuttum','Kartını bul','Bu cihazda ara','İlk kullandığın tarayıcıdan kartını aç.','Kayıtlı kod yok. Eski tarayıcını veya kart fotoğrafını dene.','E-postayla kurtar','E-postayla kurtarma şu an kullanılamıyor','Kasadan yardım al','Eski kartını veya fotoğrafını göster. Kanıt olmadan damgaları aktaramıyoruz.','Geri','Kartı e-postayla koru','Daha sonra','E-posta adresi','Kasa onay kodu (8 hane)','Kod iste','E-posta kodu (6 hane)','Doğrula','Bilgiler eşleşirse 10 dakika geçerli bir kod alacaksın.','Kod yanlış veya süresi dolmuş.','Çok fazla deneme. Daha sonra tekrar dene.','Bağlantı kurulamadı. Daha sonra tekrar dene.','Kartın artık korumada.','Yalnızca daha önce bağlanan adresler için.','Kasada kartını doğrulat ve tek kullanımlık onay kodu al.','İsteğe bağlı, yalnızca kurtarma için. Reklam yok. Adres gönderim için Resend’e iletilir. Sadece bir doğrulama değeri saklarız.','Kart bulunamadı.','Tarayıcı kodu saklayamıyor. Kartı resim olarak kaydet.','Kayıtlı kodunu aramak veya QR fotoğrafını seçmek için kart yardımını aç.'],
en:['Forgot your code?','Find your card','Search this device','Use the same browser as on your first visit.','No saved code. Try your old browser or a picture of your card.','Recover via email','Email recovery is currently unavailable','Help at the counter','Show us your old card or a photo of it. We cannot transfer stamps without proof.','Back','Protect your card via email','Later','Email address','Counter activation code (8 digits)','Request code','Email code (6 digits)','Confirm','If your details match, a code will arrive. It expires in 10 minutes.','Invalid or expired code.','Too many attempts. Try again later.','Service unavailable. Try again later.','Your card is now protected.','Previously linked addresses only.','Have your card checked at the counter for a one-time activation code.','Optional, for recovery only. No ads. Resend receives the address for delivery. We store only a verification hash.','Card not found.','This browser cannot save the code. Save a picture of the card.','Open card help to look for your code or select a saved QR image.']
};
export const words=lang=>translations[lang]||translations.en;
export function lostCard(q){
 const s=q.toLowerCase().replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 return /(?:stempel|stemp(el)?karte|stamp|loyalty|punkte|code|kod|damga|puan|treuekarte|karte|kart|card)/.test(s)&&/(vergess|vergass|verlor|weg\b|find.*nicht|nicht.*find|neue[srm]? (handy|telefon)|wiederherstell|unut|kay[ibp]|yeni telefon|lost|forgot|recover|new phone|uit.*kwijt|vergeten|uitat|humb)/.test(s)||/^(ich habe (ein )?)?neues handy[.!? ]*$/.test(s)||/meine punkte sind weg/.test(s)
}
async function request(data){
 const r=await fetch('/api/staff-write',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
 return r.json();
}
function useEmail(){
 const [enabled,set]=useState(null);
 useEffect(()=>{let alive=true;request({recovery:'status'}).then(d=>{if(alive)set(d.enabled===true)}).catch(()=>{if(alive)set(false)});return()=>{alive=false}},[]);
 return enabled
}
const btn={display:'flex',alignItems:'center',justifyContent:'center',gap:8,width:'100%',background:'#ffda81',color:'#113b2c',fontWeight:700,fontSize:14,borderRadius:14,padding:'12px 10px',margin:'10px 0',minHeight:44};
const box={textAlign:'left',color:'#f9f7ec',fontSize:13,lineHeight:1.55,margin:'12px 0',overflowWrap:'anywhere'};
const input={...btn,fontSize:16,fontWeight:500,background:'#fff'};
function EmailForm({lang,code,restore,back}){
 const t=words(lang),[challenge,set]=useState(''),[error,err]=useState(''),[busy,wait]=useState(false),[done,finish]=useState(false);
 const submit=async e=>{
  e.preventDefault();if(busy)return;
  const data=Object.fromEntries(new FormData(e.currentTarget));wait(true);err('');
  try{
   const r=await request(challenge?{recovery:'verify',challenge,otp:data.otp}:{recovery:'start',mode:code?'bind':'recover',code,...data});
   if(!r.ok)err(r.error==='limited'?t[19]:r.error==='invalid'?t[18]:t[20]);
   else if(!challenge&&r.challenge)set(r.challenge);
   else if(challenge&&r.code&&code===r.code)finish(true);
   else if(challenge&&r.code&&!code)await restore(r.code);
   else err(t[20])
  }catch{err(t[20])}finally{wait(false)}
 };
 return <div style={box}>{done?<p role="status">{t[21]}</p>:<form onSubmit={submit} key={challenge}>
 {challenge?<><p>{t[17]}</p><label>{t[15]}<input name="otp" style={input} inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"/></label></>:<>
 <p>{t[code?23:22]}</p><label>{t[12]}<input name="email" type="email" required autoComplete="email" maxLength={254} style={input}/></label>
 {code&&<label>{t[13]}<input name="activation" required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} style={input}/></label>}<p>{t[24]}</p></>}
 <button style={btn} disabled={busy}>{busy?'…':t[challenge?16:14]}</button>
 {error&&<p role="alert">{error}</p>}</form>}
 <button disabled={busy} style={{...btn,background:'transparent',color:'white'}} onClick={back}><ArrowLeft size={16}/>{t[9]}</button></div>
}
export function Rescue({lang,restore,back}){
 const t=words(lang),email=useEmail(),[method,choose]=useState(''),[error,err]=useState(''),[busy,wait]=useState(false);
 async function open(c){
 if(busy)return;wait(true);err('');
 try{if(!c){try{c=localStorage.getItem('bk_loyalty_code')}catch{}}
 if(!c)err(t[4]);else if(!await restore(c))err(t[25]);
 }catch{err(t[20])}finally{wait(false)}
 }
 return <div style={box}>
 <h2 style={{fontWeight:700,fontSize:23,letterSpacing:'-.03em',marginBottom:8}}>{t[1]}</h2>
 {method==='email'?<EmailForm lang={lang} restore={open} back={()=>{choose('');err('')}}/>:<>
 <p>{t[3]}</p>
 <button style={btn} disabled={busy} onClick={()=>open()}><Smartphone size={17}/>{t[2]}</button>
 {error&&<p role="alert">{error}</p>}
 <ReadCard lang={lang} onCode={open}/>
 {email?<button style={btn} onClick={()=>{choose('email');err('')}}><Mail size={17}/>{t[5]}</button>:email===false&&<p style={{margin:'14px 0',color:'#e4ddc9'}}>{t[6]}</p>}
 <details style={{borderBlock:'1px solid #ffffff36',padding:'12px 0'}}><summary style={{cursor:'pointer',fontWeight:700}}><Store size={15} style={{display:'inline'}}/> {t[7]}</summary><p>{t[8]}</p></details>
 <button style={{...btn,color:'white',background:'transparent'}} disabled={busy} onClick={back}><ArrowLeft size={16}/>{t[9]}</button></>}
 {method==='email'&&error&&<p role="alert">{error}</p>}</div>
}
export function Backup({code,lang}){
 const enabled=useEmail(),[mode,set]=useState(''),t=words(lang);
 return <div style={box}><SaveCard code={code} lang={lang}/>{enabled&&mode!=='skip'&&(mode==='bind'?<EmailForm lang={lang} code={code} back={()=>set('skip')}/>:<>
 <button style={btn} onClick={()=>set('bind')}><ShieldCheck size={17}/>{t[10]}</button>
 <button style={{...btn,color:'white',background:'transparent'}} onClick={()=>set('skip')}>{t[11]}</button></>)}</div>
}
export function AuthorizeBackup({code,token}){
 const enabled=useEmail(),[value,set]=useState(''),[busy,wait]=useState(false);
 useEffect(()=>{if(!value)return;const id=setTimeout(()=>set(''),600000);return()=>clearTimeout(id)},[value]);
 if(!enabled)return null;
 return <details onToggle={e=>{if(!e.currentTarget.open)set('')}} style={{fontSize:13,color:'#163e31',padding:10}}><summary style={{cursor:'pointer',fontWeight:700}}>E-Mail-Sicherung freigeben</summary>
 Nur nach Prüfung des Besitzes der ursprünglichen Karte. Bei Zweifel nicht freigeben. Keine Freigabe allein anhand von Kartennummer, Geburtstag oder Stempelzahl.
 <button disabled={busy} style={btn} onClick={async()=>{if(!confirm('Kartenbesitz geprüft? Freigabe für '+code+' erstellen?'))return;wait(true);try{const d=await request({recovery:'approve',code,staffToken:token()});set(d.ok?d.activation+' · 10 Min. gültig':d.error==='bound'?'Bereits verknüpft':'Freigabe nicht möglich')}catch{set('Freigabe nicht möglich')}finally{wait(false)}}}>Freigabecode erstellen</button>
 <strong role="status">{value}</strong></details>
}
