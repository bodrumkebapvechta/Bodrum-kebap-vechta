import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, X } from 'lucide-react';

const labels = {
  de: ['de-DE','Frage diktieren','Dein Browser kann Ton zur Erkennung an seinen Anbieter senden. Prüfe den Text vor dem Senden.','Mikrofon starten','Abbrechen','Ich höre zu …','Mikrofon gesperrt. Erlaube den Zugriff im Browser oder tippe deine Frage.','Diktieren ist hier nicht verfügbar. Bitte tippe deine Frage.','Nichts erkannt. Bitte versuche es erneut oder tippe deine Frage.'],
  en: ['en-US','Dictate your question','Your browser may send audio to its provider for recognition. Review the text before sending.','Start microphone','Cancel','Listening …','Microphone blocked. Allow access in your browser or type your question.','Dictation is unavailable here. Please type your question.','No speech detected. Try again or type your question.'],
  tr: ['tr-TR','Sesli soru sor','Tarayıcın konuşmayı yazıya çevirmek için sesi kendi hizmet sağlayıcısına gönderebilir. Göndermeden önce metni kontrol et.','Mikrofonu aç','Vazgeç','Dinliyorum …','Mikrofon izni yok. Tarayıcıdan izin ver veya sorunu yaz.','Sesli giriş kullanılamıyor. Lütfen sorunu yaz.','Ses algılanmadı. Tekrar dene veya sorunu yaz.'],
  ro: ['ro-RO','Dictează întrebarea','Browserul poate trimite sunetul furnizorului său pentru recunoaștere. Verifică textul înainte de a-l trimite.','Pornește microfonul','Anulează','Te ascult …','Microfon blocat. Permite accesul din browser sau scrie întrebarea.','Dictarea nu este disponibilă. Scrie întrebarea.','Nu am detectat vocea. Încearcă din nou sau scrie întrebarea.'],
  nl: ['nl-NL','Spreek je vraag in','Je browser kan geluid naar zijn aanbieder sturen voor spraakherkenning. Controleer de tekst voor het verzenden.','Microfoon starten','Annuleren','Ik luister …','Microfoon geblokkeerd. Geef toestemming in de browser of typ je vraag.','Dicteren is niet beschikbaar. Typ je vraag.','Geen spraak herkend. Probeer opnieuw of typ je vraag.'],
  sq: ['sq-AL','Dikto pyetjen','Shfletuesi mund t’ia dërgojë audion ofruesit të tij për njohjen e zërit. Kontrollo tekstin para dërgimit.','Aktivizo mikrofonin','Anulo','Po të dëgjoj …','Mikrofoni është bllokuar. Lejo qasjen në shfletues ose shkruaj pyetjen.','Diktimi nuk ofrohet. Shkruaj pyetjen.','Nuk u dëgjua zë. Provo sërish ose shkruaj pyetjen.'],
  ku: ['ku','Pirsa xwe bibêje','Geroka te dikare ji bo naskirina deng dengê te ji pêşkêşkerê xwe re bişîne. Berî şandinê nivîsê kontrol bike.','Mîkrofonê veke','Betal bike','Ez guhdar im …','Mîkrofon girtî ye. Di gerokê de destûr bide an pirsa xwe binivîse.','Tomarkirina deng li vir ne gengaz e. Pirsa xwe binivîse.','Deng nehat bihîstin. Dîsa biceribîne an pirsa xwe binivîse.'],
  pl: ['pl-PL','Podyktuj pytanie','Przeglądarka może przesłać dźwięk do swojego dostawcy w celu rozpoznania mowy. Sprawdź tekst przed wysłaniem.','Włącz mikrofon','Anuluj','Słucham …','Mikrofon zablokowany. Zezwól na dostęp w przeglądarce lub wpisz pytanie.','Dyktowanie jest niedostępne. Wpisz pytanie.','Nie wykryto mowy. Spróbuj ponownie lub wpisz pytanie.']
};

const action = { display:'flex', alignItems:'center', justifyContent:'center', gap:8, width:'100%', minHeight:44, borderRadius:18, fontWeight:700, padding:'8px 10px', cursor:'pointer' };
export function VoiceButton({ lang, onText, disabled }) {
  const t = labels[lang] || labels.de;
  const dialog = useRef(null), active = useRef(null);
  const [message,setMessage] = useState(2);
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const stop = () => {
    const current = active.current;
    active.current = null;
    if (!current) return;
    clearTimeout(current.timer);
    current.rec.onstart = current.rec.onend = current.rec.onresult = current.rec.onerror = null;
    try { current.rec.abort(); } catch {}
  };
  const cancel = () => { stop(); dialog.current?.close(); };
  useEffect(() => {
    cancel();
    const hide = () => { if (document.hidden) cancel(); };
    document.addEventListener('visibilitychange',hide);
    return () => { document.removeEventListener('visibilitychange',hide); stop(); };
  },[lang,disabled]);

  const open = () => {
    if (typeof dialog.current?.showModal !== 'function') { window.alert(t[7]); return; }
    setMessage(SR ? 2 : 7);
    dialog.current.showModal();
  };
  const listen = () => {
    if (!SR || disabled || active.current) return;
    try {
      const rec = new SR();
      const session = { rec };
      active.current = session;
      rec.lang = t[0];
      rec.continuous = rec.interimResults = false;
      rec.maxAlternatives = 1;
      const fail = n => { if (active.current===session) { stop(); setMessage(n); } };
      rec.onerror = e => fail(['not-allowed','service-not-allowed'].includes(e.error) ? 6 :
        ['no-speech','aborted'].includes(e.error) ? 8 : 7);
      rec.onend = () => fail(8);
      rec.onresult = e => {
        if (active.current!==session) return;
        const text = e.results?.[0]?.[0]?.transcript?.trim();
        if (!text) return fail(8);
        cancel();
        onText(text);
      };
      session.timer = setTimeout(()=>fail(8),20000);
      setMessage(5);
      window.speechSynthesis?.cancel();
      rec.start();
    } catch (e) {
      stop();
      setMessage(['NotAllowedError','SecurityError'].includes(e.name) ? 6 : 7);
    }
  };

  return <>
    <button type="button" disabled={disabled} onClick={open} aria-label={t[1]} aria-haspopup="dialog" title={t[1]}
      style={{width:42,height:42,flexShrink:0,display:'grid',placeItems:'center',borderRadius:'50%',color:'#153826',background:'#f0e5cf',opacity:disabled?.5:1}}>
      {SR ? <Mic size={19} aria-hidden/> : <MicOff size={19} aria-hidden/>}
    </button>
    <style>{'.bkVoice::backdrop{background:rgba(6,23,17,.57);backdrop-filter:blur(4px)}.bkVoice:not([open]){display:none}'}</style>
    <dialog className="bkVoice" ref={dialog} onCancel={stop} aria-label={t[1]} lang={lang}
      style={{width:'min(340px,90vw)',maxHeight:'85vh',overflowY:'auto',boxSizing:'border-box',margin:'auto',border:0,borderRadius:24,background:'#fff9ec',color:'#153826',padding:22,textAlign:'center',boxShadow:'0 14px 52px #0e241b44'}}>
      <div style={{display:'grid',placeItems:'center',margin:'0 auto 12px',width:48,height:48,borderRadius:'50%',background:message===5?'#ff8b42':'#f5e9d1'}}>
        {message>=6 ? <MicOff size={22} aria-hidden/> : <Mic size={22} aria-hidden/>}
      </div>
      <h3 style={{fontWeight:800,fontSize:19}}>{t[1]}</h3>
      <p role="status" aria-live="polite" style={{margin:'10px 0 16px',fontSize:15,lineHeight:1.45}}>{t[message]}</p>
      {(message===2 || message===8) && <button type="button" onClick={listen} style={{...action,background:'#153826',color:'#fff'}}>{t[3]}</button>}
      <button type="button" onClick={cancel} style={{...action,color:'#153826',background:'#f2e7d2',marginTop:8}}><X size={15} aria-hidden/>{t[4]}</button>
    </dialog>
  </>;
}
