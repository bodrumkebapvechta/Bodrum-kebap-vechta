import React, { useRef, useState } from 'react';
import qrcode from 'qrcode-generator';

const valid = /^BK-[A-Z0-9]{4}$/;
const labels = {
  de: ['Karte als Bild sichern','Bild herunterladen','Bild gedrückt halten und in Fotos sichern. Code nicht weitergeben.','QR-Code aus Fotos lesen','Kein gültiger Karten-Code gefunden. Bitte ein klares Bild wählen.','Diese Karte öffnen?','Öffnen','Abbrechen','Bild konnte nicht erstellt werden. Bitte einen Screenshot machen.'],
  en: ['Save card as image','Download image','Hold the image to save to Photos. Keep your code private.','Read QR from photos','No valid card code found. Choose a clear picture.','Open this card?','Open','Cancel','Image unavailable. Take a screenshot instead.'],
  tr: ['Kartı resim olarak kaydet','Görseli indir','Fotoğraflara kaydetmek için görsele basılı tut. Kodunu paylaşma.','Galeriden QR kodu oku','Geçerli kart kodu bulunamadı. Net bir görsel seç.','Bu kart açılsın mı?','Aç','Vazgeç','Görsel oluşturulamadı. Ekran görüntüsü alabilirsin.'],
  ro: ['Salvează cardul ca imagine','Descarcă imaginea','Ține apăsat pentru a salva în Fotografii. Păstrează codul secret.','Citește QR din galerie','Nu am găsit un cod valid. Alege o imagine clară.','Deschizi acest card?','Deschide','Anulează','Imagine indisponibilă. Fă o captură de ecran.'],
  nl: ['Kaart als afbeelding bewaren','Afbeelding downloaden','Houd de afbeelding ingedrukt om op te slaan. Deel je code niet.','QR-code uit foto lezen','Geen geldige kaartcode gevonden. Kies een duidelijke foto.','Deze kaart openen?','Openen','Annuleren','Afbeelding niet beschikbaar. Maak een schermafbeelding.'],
  sq: ['Ruaj kartën si imazh','Shkarko imazhin','Mbaje imazhin shtypur për ta ruajtur. Mos e ndaj kodin.','Lexo QR nga fotot','Kodi nuk u gjet. Zgjidh një foto të qartë.','Hap këtë kartë?','Hap','Anulo','Imazhi nuk u krijua. Bëj një pamje ekrani.'],
  ku: ['Kartê wek wêne tomar bike','Wêneyê daxîne','Ji bo tomarkirinê wêneyê pêlêbigire. Koda xwe parve neke.','QR ji wêneyan bixwîne','Kod nehat dîtin. Wêneyekî zelal hilbijêre.','Vê kartê veke?','Veke','Betal bike','Wêne nehat çêkirin. Wêneyê ekranê bigire.'],
  pl: ['Zapisz kartę jako obraz','Pobierz obraz','Przytrzymaj obraz, aby zapisać go w galerii. Nie udostępniaj kodu.','Odczytaj QR ze zdjęcia','Nie znaleziono kodu karty. Wybierz wyraźne zdjęcie.','Otworzyć tę kartę?','Otwórz','Anuluj','Nie udało się utworzyć obrazu. Zrób zrzut ekranu.']
};
const btn = {display:'block',width:'100%',padding:'12px 8px',borderRadius:14,background:'#e7f1e9',color:'#134631',fontSize:14,fontWeight:700,textAlign:'center',cursor:'pointer',margin:'8px auto'};
const note = {fontSize:13,color:'#365449',lineHeight:1.45,textAlign:'center'};
function cardImage(code) {
  const qr = qrcode(0,'M');
  qr.addData(code); qr.make();
  const canvas = document.createElement('canvas');
  canvas.width=800; canvas.height=1040;
  const c=canvas.getContext('2d');
  c.fillStyle='#103a2d'; c.fillRect(0,0,800,1040);
  c.textAlign='center';
  c.fillStyle='#fff9e9'; c.font='bold 54px sans-serif'; c.fillText('BODRUM KEBAP',400,97);
  c.fillStyle='#ffae5d'; c.font='bold 30px sans-serif'; c.fillText('V E C H T A   ·   S T E M P E L K A R T E',400,155);
  c.fillStyle='#fff'; c.fillRect(81,198,638,638);
  const n=qr.getModuleCount(), size=Math.floor(638/(n+8)), start=Math.floor((638-n*size)/2);
  c.fillStyle='#103a2d';
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(qr.isDark(y,x)) c.fillRect(81+start+x*size,198+start+y*size,size,size);
  c.fillStyle='#fff9e9'; c.font='bold 78px monospace'; c.fillText(code,400,940);
  c.font='28px sans-serif'; c.fillText('www.bodrumkebapvechta.de',400,1000);
  return canvas.toDataURL('image/png');
}

export function SaveCard({code,lang}) {
  const t=labels[lang]||labels.de;
  const [img,setImg]=useState(null);
  if(!valid.test(code)) return null;
  const open=img?.code===code;
  function toggle(){
    if(open) return setImg(null);
    try { setImg({code,url:cardImage(code)}); } catch { setImg({code}); }
  }
  return <div style={note}>
    <button type="button" style={btn} aria-expanded={open} onClick={toggle}>{t[0]}</button>
    {open && (img.url ? <>
      <img alt={code} src={img.url} style={{width:200,maxWidth:'100%',borderRadius:14,margin:'12px auto',display:'block',WebkitTouchCallout:'default'}}/>
      <p>{t[2]}</p>
      <a style={btn} href={img.url} download="Bodrum-Stempelkarte.png">{t[1]}</a>
    </> : <p role="alert">{t[8]}</p>)}
  </div>;
}

async function fromPhoto(file) {
  if(file.size>20*1024*1024 || !/^image\/(png|x-png|jpe?g|webp|heic|heif|avif)$/i.test(file.type)) return '';
  const src=URL.createObjectURL(file);
  try {
    const img=new Image();
    const loaded=new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail});
    img.src=src;
    const [,mod]=await Promise.all([loaded,import('jsqr')]);
    const canvas=document.createElement('canvas');
    const scale=Math.min(2,1800/Math.max(img.naturalWidth,img.naturalHeight));
    const w=Math.round(scale*img.naturalWidth),h=Math.round(scale*img.naturalHeight);
    canvas.width=w+80;canvas.height=h+80;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='white';ctx.fillRect(0,0,w+80,h+80);
    ctx.drawImage(img,40,40,w,h);
    const pixels=ctx.getImageData(0,0,w+80,h+80);
    const code=mod.default(pixels.data,pixels.width,pixels.height)?.data?.trim().toUpperCase();
    return valid.test(code)?code:'';
  } finally { URL.revokeObjectURL(src); }
}

export function ReadCard({onCode,lang}) {
  const t=labels[lang]||labels.de;
  const input=useRef(null);
  const [state,setState]=useState(null);
  const busy=state==='reading';
  async function pick(e){
    const file=e.target.files?.[0];
    e.target.value='';
    if(!file) return;
    setState('reading');
    try {setState(await fromPhoto(file)||'error');} catch {setState('error');}
  }
  return <div style={note}>
    <input hidden style={{display:'none'}} type="file" ref={input} accept="image/png,image/jpeg,image/webp,image/heic,image/heif,image/avif" onChange={pick}/>
    <button type="button" style={btn} disabled={busy} onClick={()=>{setState(null);input.current?.click()}}>{busy?'…':t[3]}</button>
    {state==='error'&&<p role="alert">{t[4]}</p>}
    {valid.test(state)&&<div role="group" aria-label={t[5]}>
      <p role="status">{t[5]} <strong>{state}</strong></p>
      <div style={{display:'flex',gap:8}}>
        <button type="button" style={btn} onClick={()=>setState(null)}>{t[7]}</button>
        <button type="button" style={{...btn,background:'#134631',color:'white'}} onClick={()=>{setState(null);onCode(state)}}>{t[6]}</button>
      </div>
    </div>}
  </div>;
}
