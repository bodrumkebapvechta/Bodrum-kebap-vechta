export function redact(raw) {
  return String(raw??'').slice(0,500).normalize('NFKC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g,' ')
    .replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+|\bBK[- ]?[A-Z0-9]{4}\b|\bre_\S+|\b(?:pin|passwort|password|şifre|code|kod)\s*[:=]?\s*\S+|\+?\d(?:[\s().\/-]*\d){4,}/giu,'…')
    .trim().slice(0,500)
}
const rules=[
 ['billing',/doppelt (?:bezahlt|berechnet|abgebucht)|zu viel (?:bezahlt|berechnet)|falsch berechnet|rückerstattung|abgebucht|charged twice|overcharged|refund|fazla (?:para|ücret)|iki kez çek|iade|dublu|dubbel betaald|podwójnie|dy herë|pereyên min/],
 ['missing',/fehlt|fehlte|fehlen|vergessen (?:zu liefern|einzupacken)|falsche[snmr]? (?:essen|lieferung|bestellung|pizza|gericht)|nicht (?:bekommen|erhalten|geliefert)|missing|wrong (?:item|order|food)|eksik|yanlış (?:geldi|sipariş|ürün)|lipse|ontbreek|mungon|kêm e|brakuj/],
 ['delay',/zu spät|verspät|warte (?:schon|seit)|lange gewartet|too late|waiting for|delayed|geç geldi|gecik|bekliyorum|întârzi|te laat|me vonesë|dereng|spóźni/],
 ['service',/unfreundlich|unhöflich|unverschämt|rude|impolite|kaba davrand|saygısız|ilgisiz|nepoliticos|onvriendelijk|pasjell|bêedeb|niemił/],
 ['quality',/\bkalt\b|kaltes|kalte |verdorben|verbrannt|ungenießbar|haar im|roh geblieben|schmeckt nicht|schlecht|\bcold\b|burnt|spoiled|undercooked|soğuk|yanmış|bayat|bozuk|kötü|\brece\b|arsă|koud|verbrand|ftohtë|sar bû|zimn[aye]|przypalon/],
 ['other',/beschwer|reklam|unzufrieden|enttäuscht|complain|şikaye|memnun değil|plângere|klacht|ankesë|gilî|skarga/]
]
export function classify(q){
 const s=String(q).normalize('NFC').replaceAll('İ','i').toLowerCase()
 if(/(?:kalt(?:e[nrs]?)? getränk|cold drinks?|soğuk içecek|kalte soße)/.test(s)&&!/(war |was |bekommen|geldi)/.test(s))return 'question'
 return rules.find(([,re])=>re.test(s))?.[0]||'question'
}
export const categories={question:'Offene Frage',quality:'Qualität',missing:'Fehlend / falsch',delay:'Wartezeit',service:'Service',billing:'Abrechnung',other:'Beschwerde'}
const strings={
 de:['Was gibt es bis 10 €?','Allergene Nr. 13','Das tut mir leid. Du kannst die Nachricht an unser Team weitergeben.','Das kann ich nicht sicher beantworten. Bitte frag unser Team.','Ans Team senden','Nur dieser Text wird an unser Team geschickt. Keine persönlichen oder medizinischen Angaben.','Im Teampostfach angekommen.','Nicht gesendet. Bitte ruf uns an.','Anrufen','Frage senden','Frage bearbeiten'],
 tr:['10 € ile ne yiyebilirim?','13 numaralı ürünün alerjenleri','Bunu yaşadığına üzüldüm. Mesajını ekibimize iletebilirsin.','Kesin bir yanıt veremiyorum. Ekibimize sorabilirsin.','Ekibe ilet','Yalnız bu metin ekibe gider. Kişisel veya sağlık bilgisi yazma.','Mesajın ekibe ulaştı.','Gönderilemedi. Lütfen bizi ara.','Ara','Soruyu gönder','Soruyu düzenle'],
 en:['What can I get for €10?','Allergens #13','Sorry about that. You can forward your message to our team.','I cannot confirm that. Please ask our team.','Send to team','Only this text goes to staff. Omit personal and medical details.','Received by our team.','Not sent. Please call us.','Call','Send question','Edit question'],
 ro:['Ce pot lua cu 10 €?','Alergeni nr. 13','Ne pare rău. Poți trimite mesajul echipei.','Nu pot confirma. Întreabă echipa.','Trimite echipei','Trimitem doar acest text. Fără date personale sau medicale.','Mesaj primit.','Trimitere eșuată. Sună-ne.','Sună','Trimite','Editează'],
 nl:['Wat kost maximaal 10 €?','Allergenen nr. 13','Wat vervelend. Je kunt je bericht doorsturen.','Vraag het ons team voor de zekerheid.','Stuur naar team','Alleen deze tekst wordt gedeeld. Geen persoonlijke of medische gegevens.','Bericht ontvangen.','Niet verstuurd. Bel ons.','Bel','Verstuur','Bewerk'],
 sq:['Çfarë ka deri në 10 €?','Alergjenët nr. 13','Na vjen keq. Mund t’ia dërgosh mesazhin ekipit.','Pyet ekipin për siguri.','Dërgo ekipit','Vetëm ky tekst dërgohet. Pa të dhëna personale apo mjekësore.','Mesazhi u pranua.','Nuk u dërgua. Na telefono.','Telefono','Dërgo','Ndrysho'],
 ku:['Bi 10 € çi heye?','Alerjenên 13','Em xemgîn in. Tu dikarî peyamê ji tîmê re bişînî.','Ji bo piştrastiyê ji tîmê bipirse.','Ji tîmê re bişîne','Tenê ev nivîs tê şandin. Agahiyên kesane an tenduristiyê nenivîse.','Peyam hat.','Nehat şandin. Telefon bike.','Telefon bike','Bişîne','Biguherîne'],
 pl:['Co zjem do 10 €?','Alergeny nr 13','Przykro nam. Możesz przekazać wiadomość obsłudze.','Zapytaj obsługę, aby się upewnić.','Wyślij obsłudze','Wysyłamy tylko ten tekst. Bez danych osobowych i medycznych.','Otrzymaliśmy wiadomość.','Nie wysłano. Zadzwoń.','Zadzwoń','Wyślij','Edytuj']
}
export const words=lang=>strings[lang]||strings.de
