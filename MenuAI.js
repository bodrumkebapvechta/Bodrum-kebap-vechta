// Only display positive declarations from the café's menu. A missing code is not
// evidence of absence. Do not derive safety claims from a product description.
const copy = {
  de: ['Allergene laut Karte','Bitte nenne den genauen Namen oder die Nummer des Gerichts.','Keine eindeutigen Angaben.','Spuren sind möglich. Bitte kläre Allergien vor der Bestellung mit unserem Team.','Pro Person, ohne Extras','Kein passendes Gericht gefunden.','Wie hoch ist dein Budget in Euro?'],
  en: ['Allergens listed on the menu','Please give the exact dish name or number.','The information is incomplete.','Traces are possible. Please check with our team before ordering if you have allergies.','Per person, excluding extras','No dishes match.','What is your budget in euros?'],
  tr: ['Menüde belirtilen alerjenler','Yemeğin tam adını veya numarasını yazar mısın?','Bilgiler yetersiz veya tutarsız.','Eser miktarda başka alerjenler bulunabilir. Alerjin varsa siparişten önce ekibimize danış.','Kişi başı, ekstralar hariç','Uygun yemek bulunamadı.','Bütçen kaç avro?'],
  ro: ['Alergeni din meniu','Scrie numele exact sau numărul preparatului.','Informații incomplete.','Pot exista urme. Dacă ai alergii, discută cu echipa înainte de a comanda.','De persoană, fără suplimente','Nu am găsit preparate potrivite.','Ce buget ai în euro?'],
  nl: ['Allergenen volgens de kaart','Geef de exacte naam of het nummer van het gerecht.','Onvoldoende informatie.','Sporen zijn mogelijk. Bespreek allergieën vóór het bestellen met ons team.','Per persoon, zonder extra’s','Geen passend gerecht gevonden.','Wat is je budget in euro’s?'],
  sq: ['Alergjenët sipas menusë','Shkruaj emrin e saktë ose numrin e pjatës.','Të dhëna të paplota.','Mund të ketë gjurmë. Nëse ke alergji, pyet stafin para se të porositësh.','Për person, pa shtesa','Nuk u gjet asnjë pjatë e përshtatshme.','Sa euro është buxheti yt?'],
  ku: ['Alerjenên di lîsteyê de','Navê tam an jimara xwarinê binivîse.','Agahî ne temam in.','Dibe ku şop hebin. Ger alerjiya te hebe, berî siparîşê ji me bipirse.','Ji bo her kesî, bê zêde','Xwarina guncaw nehat dîtin.','Budçeya te çend euro ye?'],
  pl: ['Alergeny według menu','Podaj dokładną nazwę lub numer dania.','Brak jednoznacznych informacji.','Możliwe ilości śladowe. Jeśli masz alergię, zapytaj obsługę przed zamówieniem.','Na osobę, bez dodatków','Brak pasujących dań.','Jaki masz budżet w euro?']
};
const labels = {
  sq: ['Drithëra me gluten','Selino','Kikirikë','Susam','Vezë','Krustace','Fruta me lëvozhgë','Sojë','Qumësht','Peshk','Mustardë','Dioksid squfuri / sulfite','Lupin','Molusqe'],
  ku: ['Zadên bi gluten','Kereviz','Fistiqên erdê','Kuncî','Hêk','Krûstase','Gûzên qalikdar','Soya','Şîr','Masî','Xerdel','Dîoksîda kelûrê / sulfît','Lupîn','Molusk'],
  pl: ['Zboża zawierające gluten','Seler','Orzeszki ziemne','Sezam','Jaja','Skorupiaki','Orzechy','Soja','Mleko','Ryby','Gorczyca','Dwutlenek siarki / siarczyny','Łubin','Mięczaki']
};
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/ß/g,'ss').replace(/ł/g,'l').replace(/[^a-z0-9]+/g,' ').trim();
const allergy = /allerg|alerj|alerg|unvertrag|intoler|zoliak|celiac|colyak|gluten|laktos|lactos|laktoz|lactoz|milch|milk|dairy|sutsuz|\bsut|\bei(er|frei|w[ei]iss)?\b|\beggs?\b|yumurta|nuss|nuss|peanut|\bnuts?\b|fistik|findik|sesam|susam|soja|soya|\bsoy\b|sellerie|celery|kereviz|senf|mustard|hardal|weizen|wheat|bugday|schalenfrucht|shellfish|krebstier|sulfi|lupin|mollusc|noten|melk|lapte|\boua?\b|eieren|qumesht|\bvez|\bhek\b|\bsir\b|\bguz\b|\barre\b|orzech|mlek|\bjaj|nuci|\bbez jaj|\bspuren\b|(?:ohne|without|contains?|mit|kein) (?:fisch|fish|thunfisch)|balik var/;
const printedName = it => (it.number ? '#' + it.number + ' ' : '') + (it.localized || it.name);
const currency = n => (n/100).toFixed(2).replace('.',',') + ' €';
function lookup(q,items,legend,lang,t) {
  const unknown = message => ({intent:'allergen',unresolved:true,text:message+'\n'+t[3]});
  const numbers = q.match(/\b\d{1,3}[a-z]?\b/g) || [];
  const names = items.filter(it=>[it.name,it.localized].some(n=>n && (' '+q+' ').includes(' '+norm(n)+' ')));
  const byNo = items.filter(it=>it.number && numbers.includes(it.number));
  const matches = names.length ? names : byNo;
  if(matches.length!==1 || byNo.some(it=>!matches.includes(it))) return unknown(t[1]);
  const it = matches[0], codes = String(it.alg||'').toLowerCase().split(',').map(s=>s.trim()).filter(s=>!/^\d+$/.test(s));
  // Withhold potentially contradictory labels instead of silently "fixing" them.
  const ingredients = norm(it.name+' '+(it.desc||''));
  const conflict = [[/\b(ei|eier)\b/,'e'],[/sahne|milch|kase|mozzarella|butter/,'i'],[/thunfisch|lachs/,'j'],[/sesam/,'d'],[/soja/,'h']].some(([re,c])=>re.test(ingredients)&&!codes.includes(c));
  if(conflict || !codes.length || codes.some(c=>!/^[a-n]$/.test(c)||!legend[c]?.de)) return unknown(printedName(it)+' · '+t[2]);
  const namesForCodes = codes.map(c=>legend[c][lang] || labels[lang]?.[c.charCodeAt(0)-97] || legend[c].de);
  return {intent:'allergen',text:printedName(it)+'\n'+t[0]+' · '+namesForCodes.join(', ')+'\n\n'+t[3]};
}
const categories = [
  [/familienpizza|family pizza|aile pizza/,'familienpizza'],[/pizzabrot/,'pizzabrot'],[/pizza/,'pizza'],[/calzone/,'calzone'],[/nudel|pasta|makarna|spaghetti|makkaroni|makaron/,'nudeln'],[/salat|salad|salata|sałat/,'salat'],[/schnitzel/,'schnitzel'],[/baguette/,'baguette'],[/rollo/,'rollo'],[/keba[bp]|doner|doener|durum|falafel/,'kebap']
];
export function menuReply(input,lang,{items=[],legend={}}={}) {
  const t=copy[lang] || copy.en;
  const raw=String(input).toLowerCase(), q=norm(raw);
  if(allergy.test(q)) return lookup(q,items,legend,lang,t);
  const amount=raw.match(/€\s*(\d{1,4}(?:[.,]\d{1,2})?)/) || raw.match(/(?:^|[^\d.,])(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|euro|eur\b|avro|evro)/) ||
    raw.match(/(?:unter|bis(?: zu)?|budget|bütçe[m]?|butce[m]?|under|below|up to|max(?:imal)?|onder|poniżej|nën|sub|en fazla|buget|budżet|buxhet|budçe)\s*[:=]?\s*€?\s*(\d{1,4}(?:[.,]\d{1,2})?)(?![\d.,:])/);
  const ask = {intent:'budget',text:t[6]};
  if(!amount) return /\b(budget|butce|buget|budzet|buxhet|budce)/.test(q)?ask:null;
  const group = q.match(/\b(\d+)\s*(?:personen|leute|people|persons?|kisi|persoane|personen|osob|veta|kes)\b/);
  const count=group?Number(group[1]):1;
  if(!count || count>100)return ask;
  const exclusive=/\b(unter|under|below|onder|ponizej|nen|sub|less than|alti|altinda|az)\b/.test(q);
  const limit=Math.floor((Math.round(Number(amount[1].replace(',','.'))*100)-(exclusive?1:0))/count);
  const cat=categories.find(([re])=>re.test(q))?.[1];
  const weekend=['Fri','Sat','Sun'].includes(new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Berlin',weekday:'short'}).format(new Date()));
  const veg=/vegetar|vejetaryen|wegetaria|vegjetar|veggie|fleischlos|etsiz|meatless/.test(q);
  const fits=[];
  for(const item of items) {
    if(item.soldOut || (item.weekend&&!weekend) || item.catKey==='getraenke' || /^Portion /.test(item.name) || (cat && item.catKey!==cat))continue;
    if(/vegan/.test(q) || (veg && !/vegetar|falafel|margherita/i.test(item.name)))continue;
    if(['falafel','spaghetti','durum','lahmacun','kapsalon'].some(key=>q.includes(key)&&!norm(item.name).includes(key)))continue;
    const sizes=item.priceSmall!=null?[[item.priceSmall,22],[item.priceLarge,28]]:[[item.price,0]];
    const requested=q.match(/\b(22|28)\s*cm/);
    for(const [value,size] of sizes){
      const cents=Math.round(Number(value)*100);
      if(!Number.isFinite(cents)||cents<=0||cents>limit|| (requested && size!==Number(requested[1])))continue;
      fits.push({item,cents,size});break;
    }
  }
  if(!fits.length)return {intent:'budget',text:t[5]};
  fits.sort((a,b)=>a.cents-b.cents);
  const unique=[...new Map(fits.slice().reverse().map(x=>[x.item.catKey,x])).values()].sort((a,b)=>a.cents-b.cents);
  const shown=[...unique,...fits.filter(x=>!unique.includes(x))].slice(0,4);
  return {intent:'budget',text:t[4]+' · ≤ '+currency(limit)+'\n'+shown.map(({item,cents,size})=>'• '+printedName(item)+(size?' ('+size+' cm)':'')+' · '+currency(cents)).join('\n')};
}
