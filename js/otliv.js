/* ==================== ЦЕХ «ОФОРМЛЕНИЕ ОТЛИВ» ====================
   Второе оформление приложения — «Отлив» (светлое и тёмное), рядом с розовым. Выбор — в настройках,
   хранится на устройстве (colorist_skin), не в базе: база ездит на сервер, и новое устройство
   при первом обмене переключило бы оформление на всех остальных.
   По умолчанию: на устройстве уже есть данные — розовое (так было до обновления), пусто — «Отлив».
   Данные, окна и вся логика — общие: экраны здесь только рисуются по-другому, окна (openSheet)
   те же, их перекрашивает css/otliv.css. Розовое при выбранном «Отливе» не трогается.
   Макет и история решений — proto/otliv.html в ветке «макеты». */

const SKIN_KEY = 'colorist_skin';
/* pink — розовое, light — «Отлив» светлое, dark — «Отлив» тёмное (спейс-грей) */
const ОФОРМЛЕНИЯ = { pink:'Розовое', light:'Светлое', dark:'Тёмное' };
function оформлениеПоУмолчанию(db){
  const есть = db && ((db.materials||[]).length || (db.works||[]).length || (db.services||[]).length);
  return есть ? 'pink' : 'light';
}
function оформление(){ const k=localStorage.getItem(SKIN_KEY); return ОФОРМЛЕНИЯ[k] ? k : 'pink'; }
function отлив(){ return document.documentElement.dataset.skin==='otliv'; }
/* Эмодзи в окнах «Отлива» вырезаются: картинки-значки там чужие. Вырезаем только эмодзи,
   а не весь блок U+2600–27BF: в нём лежат ✕ ✓ ✗ — значки кнопок («Убрать строку», закрыть шторку)
   и статусов («Синхронизировано ✓»); с блоком целиком кнопки становились пустыми кружками.
   Остаются: ✕ ✓ ✗. Вырезаются: всё U+1F000–1FAFF (🗑 📥 💾 🔎 …), U+2B00–2BFF (⬆ ⭐ …), ▶ ◀
   и из блока U+2600–27BF то, что есть в текстах приложения: ✂ ✅ ✏ ✨ ⚠; FE0F и ZWJ — хвосты эмодзи.
   Новый символ из этого блока в тексте — решить здесь: значок оставить или вписать в список. */
const ЭМОДЗИ=/[\u{1F000}-\u{1FAFF}\u{2B00}-\u{2BFF}\u{25B6}\u{25C0}\u{2702}\u{2705}\u{270F}\u{2728}\u{26A0}\u{FE0F}\u{200D}]\s*/gu;
function безЭмодзиТекст(s){ return String(s).replace(ЭМОДЗИ,''); }
/* Длинное название, которое не влезло в две строки карточки: первая строка — начало целыми словами,
   сколько влезет, вторая — «…» и конец, сколько влезет («Очень длинное» / «…1 для проверки»).
   Названия одного склада чаще различаются концом («шаг 1» и «шаг 2», «номер 1» и «номер 2»):
   обрезка с конца давала восемь одинаковых «Очень длинное…». Многоточие — только в начале второй
   строки, первая не режется. влезает(текст) — помещается ли текст в одну строку (меряет вызывающий).
   [первая, вторая]; ничего не выпало — вторая без многоточия. */
function названиеВДвеСтроки(s, влезает){
  const w=String(s).split(/\s+/).filter(Boolean);
  if(w.length<2) return [w.join(' '), ''];
  let i=1, j=w.length-1;                                // первая — w[0..i), вторая — w[j..)
  while(i<w.length-1 && влезает(w.slice(0, i+1).join(' '))) i++;
  while(j-1>=i && влезает('…'+w.slice(j-1).join(' '))) j--;
  return [w.slice(0, i).join(' '), (j>i ? '…' : '')+w.slice(j).join(' ')];
}
/* выбор оформления из розовых настроек */
function оформлениеSheet(){
  const тек=оформление();
  openSheet('Оформление', `<div class="bchips">${Object.entries(ОФОРМЛЕНИЯ).map(([k,t])=>
    `<button class="${k===тек?'on':''}" onclick="closeSheet();Отлив.применить('${k}')">${t}</button>`).join('')}</div>`,
    [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}

const Отлив = (()=>{
  /* ---------- цвет капли и подписи карточки ---------- */
  const NF=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
  /* цвет пряди: уровень тона (1 чёрный … 12 суперблонд) + первое направление (.1 пепел, .3 золото…).
     Эти цвета не в :root, хоть правило «цвета — через палитру»: это не тема, а данные — оттенок краски
     на волосах. Капля 6.3 одинаково золотисто-русая в светлом и тёмном, при любой будущей палитре. */
  const ТОН=['#1c1512','#2e211b','#432d23','#5a3e2d','#75523a','#93704d','#b18b63','#cba97f','#e0c59d','#efdcba','#f5e8cf','#f8efdf'];
  const НАПР={1:'#8c99ab',2:'#8d6fa3',3:'#d6a73c',4:'#c8682a',5:'#8f3535',6:'#b52530',7:'#6e5a38',8:'#6f86b4'};
  const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const mix=(a,b,t)=>{ const x=hx(a),y=hx(b); return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join(''); };
  const тень=(c,k)=>k<0?mix(c,'#000000',-k):mix(c,'#ffffff',k);
  function цвет(m){
    const c=номерМатериала(m), ч=частиНомера(c);
    // уровень — и у буквенного номера (7N → 7, буква N — натуральный, без направления); у BBC18 уровня нет
    if(m.тип==='краска' && c && ч.ур!=null){
      const lv=ч.ур, d=/^\d/.test(ч.тон) ? +ч.тон[0] : 0;
      if(lv===0) return d? НАПР[d]||'#cfcfcf' : '#dcdcd8';
      const base=ТОН[Math.min(12,Math.max(1,lv))-1];
      return d? mix(base, НАПР[d]||base, lv>=8?.35:.25) : base;
    }
    if(/желт/i.test(m.название)) return '#e3bf3c';
    if(/син/i.test(m.название)) return '#3d5ba8';
    if(/розов/i.test(m.название)) return '#df7a9b';
    if(m.тип==='оксид') return '#f3f1ec';
    return '#e6e2d8';
  }
  const vars=c=>`--c:${c};--c1:${тень(c,-.26)};--c2:${тень(c,.14)}`;
  // 7N — на полке 7 (раньше +'7N' давал NaN, и материал не попадал ни на одну полку); BBC18 — в «Другие»
  const уровень=m=>{ const c=m.тип==='краска'&&номерМатериала(m); return c? частиНомера(c).ур : null; };
  const нет=m=>m.остаток_г<=0, мало=m=>m.остаток_г>0 && stockState(m).badge==='r', исход=m=>!нет(m)&&!мало(m)&&stockState(m).badge==='a';
  const срочно=m=>нет(m)||мало(m);
  /* номер оттенка — крупно; серия или бренд — мелко; для оксидов и прочего — название */
  function имя(m){
    // номер и процент — из полей материала (с задания 26), в канонической записи: «0/0» OLLIN — 0.0
    const н=номерМатериала(m);
    if(m.тип==='краска' && н) return н;
    if(m.тип==='оксид'){ const p=процентМатериала(m); if(p) return p.replace('.',',')+' %'; }
    return основаНазвания(m).replace(/^краска\s+/i,'').replace(/^прямой\s+пигмент/i,'Пигмент').replace(/\s*\([^)]*\)\s*$/,'').replace(/\s*[·•].*$/,'');
  }
  /* мелко под номером — серия из поля (не обрезок названия), нет серии — бренд */
  function подпись(m){
    if(m.тип==='краска' && номерМатериала(m)) return m.серия!==undefined ? (m.серия || _безТире(m.бренд))
      : (m.название.replace(/^краска\s+/i,'').replace(найтиНомер(m.название).сырой,'').replace(/\s+/g,' ').trim() || _безТире(m.бренд));
    return _безТире(m.бренд);
  }
  function статус(m){
    const уп=m.остаток_г/(m.нетто_г||1), дн=хватитДней(m,DB.works,todayISO());
    return нет(m)?'закончилась':мало(m)?'мало':исход(m)?'заканчивается':уп>=1.05?`${NF.format(уп)} ${Number.isInteger(+NF.format(уп).replace(',','.'))?plural(+NF.format(уп),'упаковка','упаковки','упаковок'):'упаковки'}`:дн&&дн<365?'хватит на '+срокХватит(дн):'';
  }
  const доля=m=>Math.max(0,Math.min(1,m.остаток_г/(m.нетто_г||1)));
  /* на полке — сначала серии, которых на складе больше (у Вари Lumia, потом BB): раньше это были две зашитые
     в код серии; теперь — по полю серия у любого мастера */
  let _ранг=new Map();
  const ранжировать=list=>{ _ранг=new Map(); list.forEach(m=>{ const k=m.серия||''; _ранг.set(k, (_ранг.get(k)||0)+1); }); };
  const РАНГ=m=>m.серия ? -(_ранг.get(m.серия)||0) : 0;
  const поКоду=(a,b)=>РАНГ(a)-РАНГ(b)||(номерМатериала(a)||'').localeCompare(номерМатериала(b)||'',undefined,{numeric:true})||a.название.localeCompare(b.название,'ru');
  /* краска: полки по уровням 12 … 1, потом нулевой уровень, потом без номера */
  function полки(краска){
    ранжировать(краска);
    const out=[], уровни=[...new Set(краска.map(уровень).filter(l=>l>0))].sort((a,b)=>b-a);
    for(const l of уровни) out.push({id:l, n:String(l), items:краска.filter(m=>уровень(m)===l).sort(поКоду)});
    const ноль=краска.filter(m=>уровень(m)===0); if(ноль.length) out.push({id:0, n:'0', items:ноль.sort(поКоду)});
    const без=краска.filter(m=>уровень(m)===null); if(без.length) out.push({id:'x', n:'Другие', w:1, items:без.sort(поКоду)});
    return out;
  }
  const ДАТА=()=>new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'}).format(new Date());

  /* ---------- значки ---------- */
  const svg=(p,w=1.6)=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const ЛУПА=svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',1.8);
  const СТРЕЛКА=svg('<path d="m9 6 6 6-6 6"/>',2), ВПРАВО=СТРЕЛКА, ВЛЕВО=svg('<path d="m15 6-6 6 6 6"/>',2);
  const ПЛЮС=svg('<path d="M12 5v14M5 12h14"/>',1.8);
  const КОРЗИНА=svg('<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7M10.2 11v6M13.8 11v6"/>');
  const КЛЮЧ=svg('<path d="M14.7 6.3a3.7 3.7 0 0 0-5 5l-6 6 2 2 6-6a3.7 3.7 0 0 0 5-5l-2.2 2.2-2-2Z"/>');
  const ПРИХОД=svg('<path d="M12 3v9.5M8.6 9.1 12 12.5l3.4-3.4"/><path d="M5 15.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2.5"/>',1.8);
  const ИК={
    theme:'<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8v16.4A8.2 8.2 0 0 0 12 3.8Z" fill="currentColor" stroke="none"/>',
    order:'<path d="M3.5 4.5h2.2l2 10.2h10.4l1.9-7.2H6.6"/><circle cx="9.2" cy="18.6" r="1.4"/><circle cx="16.6" cy="18.6" r="1.4"/>',
    dict:'<path d="M5.5 5.5A2 2 0 0 1 7.5 3.5h11v14h-11a2 2 0 0 0-2 2Z"/><path d="M5.5 19.5a2 2 0 0 0 2 2h11v-4"/><path d="M9.5 8h5M9.5 11h3.5"/>',
    care:'<path d="M12 3.2s6.4 7.2 6.4 11.4a6.4 6.4 0 0 1-12.8 0c0-4.2 6.4-11.4 6.4-11.4Z"/>',
    mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>',
    cloud:'<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.5a4.5 4.5 0 0 0 0 9Z"/>',
    archive:'<rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>',
    trash:'<path d="M4.5 7h15M9.5 7V4.8h5V7"/><path d="M6.5 7l.9 12.2A2 2 0 0 0 9.4 21h5.2a2 2 0 0 0 2-1.8L17.5 7"/><path d="M10.5 11v6M13.5 11v6"/>'};
  const руб=v=>`${Math.round(v).toLocaleString('ru-RU')}<small>₽</small>`;
  const минус=n=>String(n).replace('-','−');
  const период=(k,текущий)=>`<div class="seg in" role="group" aria-label="Период">${W_PERIODS.map(([p,l])=>`<button type="button" data-p="${p}" class="${текущий===p?'up':''}" aria-pressed="${текущий===p}">${l}</button>`).join('')}</div>`
    +(текущий==='month'?`<div class="mnav"><button type="button" class="arr up" data-m="-1" aria-label="Прошлый месяц">${ВЛЕВО}</button>
      <span class="t">${monthLabel()}</span><button type="button" class="arr up" data-m="1" aria-label="Следующий месяц" ${_monthOff>=0?'disabled':''}>${ВПРАВО}</button></div>`:'');

  /* ---------- Склад ---------- */
  function карточка(m){
    const f=доля(m), cls=нет(m)?'gone':мало(m)?'low':'', st=статус(m), n=имя(m), sub=подпись(m), номер=m.тип==='краска'&&номерМатериала(m) || m.тип==='оксид'&&процентМатериала(m);
    const порог=m.нетто_г&&m.мин_остаток_г>0&&m.мин_остаток_г<m.нетто_г ? (m.мин_остаток_г/m.нетто_г*100).toFixed(1) : null;
    const цена=gpr(m)>0 ? NF.format(gpr(m))+' ₽/г' : 'нет цены';
    // длинное название без номера — под стеклом на всю ширину карточки: рядом со стеклом его ширина ~80 px
    const под=!номер && n.length>16;
    return `<button type="button" class="mc up ${cls}" data-mat="${m.id}" aria-label="${esc(sub)} ${esc(n)}, ${нет(m)?'нет':NF.format(m.остаток_г)+' г'}${st?', '+st:''}">
      <span class="hd${под?' wide':''}"><span class="glass" style="${vars(цвет(m))}" aria-hidden="true"></span>
        <span class="code${номер?'':' long'}"><span class="num">${esc(n)}</span>${sub?`<span class="nm">${esc(sub)}</span>`:''}</span></span>
      <span class="strand in" aria-hidden="true">${порог?`<b class="tick" style="left:${порог}%"></b>`:''}<i style="${vars(цвет(m))};width:${(f*100).toFixed(1)}%"></i></span>
      <span class="row"><span class="g">${нет(m)?'0':NF.format(m.остаток_г)}<small>г</small></span>${st?`<span class="st">${st}</span>`:цена?`<span class="st">${цена}</span>`:''}</span></button>`;
  }
  /* те же группы, что в розовом; краска — полками по уровням, уровень виден на шкале справа */
  const БЛОКИ=Object.keys(TYPE).map(k=>({k, t:TYPE[k]}));
  const полкиHtml=П=>П.map(p=>`<section class="shelf" id="s-${esc(p.id)}" aria-label="${p.w?esc(p.n):'Уровень '+esc(p.n)}">${p.w?`<header class="lvl"><span class="n w">${esc(p.n)}</span></header>`:''}<div class="grid">${p.items.map(карточка).join('')}</div></section>`).join('');
  function склад(){
    const z=DB.materials.filter(срочно).length;
    return `<div class="o-sklad"><section class="hero" aria-label="Сводка"><h1 class="sr">Склад</h1>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">${z?`<button class="order" type="button" id="oOrder">${z} ${plural(z,'позиция','позиции','позиций')} к заказу${СТРЕЛКА}</button>`:'<span></span>'}
      ${DB.materials.length?`<button class="order fas" type="button" onclick="фасовкаSheet()">Фасовка${СТРЕЛКА}</button>`:''}</div></section>
      <label class="find in">${ЛУПА}<input id="oQ" type="search" placeholder="Оттенок, серия, бренд" autocomplete="off" spellcheck="false" aria-label="Поиск по складу" value="${esc(_stockQuery)}">
        <button class="x" type="button" id="oQx" ${_stockQuery?'':'hidden'} aria-label="Очистить поиск">✕</button></label>
      <div class="list" id="shelf" aria-live="polite"></div></div>`;
  }
  function полкиСклада(){ полкиБезПодгонки(); вместитьНазвания(document.getElementById('shelf')); }
  /* Название без номера — не больше двух строк (line-clamp). Не влезло — «начало» / «…конец»
     (названиеВДвеСтроки), строки меряем по факту: ширина карточки и шрифт на телефонах разные.
     Полное название — в data-full и в aria-label карточки. */
  function вместитьНазвания(root){
    if(!root) return;
    root.querySelectorAll('.mc .code.long .num').forEach(el=>{
      const full=el.dataset.full || (el.dataset.full=el.textContent);
      el.textContent=full;
      if(el.scrollHeight<=el.clientHeight+1) return;
      const строка=parseFloat(getComputedStyle(el).lineHeight)||16;
      const влезает=t=>{ el.textContent=t; return el.scrollHeight<=строка*1.5; };
      const [a, b]=названиеВДвеСтроки(full, влезает);
      el.replaceChildren(document.createTextNode(a), document.createElement('br'), document.createTextNode(b));
      if(el.scrollHeight>el.clientHeight+1) el.textContent=full;   // не вышло (слово длиннее строки) — обрезка с конца, как раньше
    });
  }
  function полкиБезПодгонки(){
    const box=document.getElementById('shelf'), rail=document.getElementById('rail'); if(!box) return;
    const q=_stockQuery.trim().toLowerCase();
    // пустой склад ведёт к делу, как в розовом: «Приход» — один вход и для первого заполнения
    if(!DB.materials.length){ const ждём=учётЖдётСервера(), черн=typeof черновикСписка==='function' ? черновикСписка() : '';
      box.innerHTML=`${черн?`<button type="button" class="up o-draft" onclick="складСпискомSheet()"><b>Приход: черновик</b><span class="cap">${черн}</span></button>`:''}<div class="o-empty up">Склад пуст${ждём?`<p class="cap">${ждём}</p>`:''}<div class="acts">
      <button type="button" class="acc" onclick="складСпискомSheet()">Приход</button></div></div>`; rail.hidden=true; return; }
    if(q){ const list=sortMats(DB.materials.filter(поСкладу(q))); rail.hidden=true;
      box.innerHTML=list.length ? `<p class="found">Найдено: ${list.length}</p><div class="grid">${list.map(карточка).join('')}</div>` : '<div class="o-empty up">Ничего не нашлось</div>'; return; }
    let h='', П=[];
    if(typeof черновикСписка==='function' && черновикСписка()) h+=`<button type="button" class="up o-draft" onclick="складСпискомSheet()"><b>Приход: черновик</b><span class="cap">${черновикСписка()}</span></button>`;
    for(const g of БЛОКИ){
      const items=DB.materials.filter(m=>m.тип===g.k); if(!items.length) continue;
      const малоN=items.filter(m=>m.остаток_г<=m.мин_остаток_г).length, open=!!_stockOpen[g.k];
      h+=`<section class="grp${open?' open':''}"><button type="button" class="gh" data-g="${g.k}" aria-expanded="${open}"><span class="t">${g.t}</span><span class="n">${items.length}</span>${малоN?`<span class="low">${малоN} мало</span>`:''}${СТРЕЛКА}</button>`;
      if(open){ if(g.k==='краска'){ П=полки(items); h+=`<div class="gb">${полкиHtml(П)}</div>`; } else h+=`<div class="gb"><div class="grid">${sortMats(items).map(карточка).join('')}</div></div>`; }
      h+='</section>';
    }
    box.innerHTML=h; rail.hidden=!П.length;
    rail.innerHTML=П.map(p=>`<button type="button" data-id="${p.id}" aria-label="${esc(p.n)}">${p.w?'…':p.n}</button>`).join('');
    отметь();
  }
  /* подсветка текущей полки на шкале */
  function отметь(){ const y=window.scrollY+120; let cur=null; document.querySelectorAll('.shelf').forEach(s=>{ if(s.offsetTop<=y) cur=s.id.slice(2); });
    document.querySelectorAll('#rail button').forEach(b=>b.setAttribute('aria-current', b.dataset.id===cur?'true':'false')); }

  /* ---------- Услуги: просто прайс-лист ---------- */
  const цена=s=>{ const a=svcFrom(s), b=svcTo(s), f=v=>Math.round(v).toLocaleString('ru-RU'); return (b>a?f(a)+' – '+f(b):f(a))+'<small>₽</small>'; };
  function услуги(){
    return `<h1 class="sr">Услуги</h1><div class="gh" role="heading" aria-level="2" style="cursor:default"><span class="t">Прайс-лист</span><span class="n">${DB.services.length}</span></div>
      <div class="svc-list">${DB.services.length ? DB.services.map(s=>`<button type="button" class="sv up" data-svc="${s.id}"><span class="ico" aria-hidden="true">${svcSvg(s)}</span>
        <span class="nm">${esc(s.название)}</span><span class="pr"><b>${цена(s)}</b></span></button>`).join('') : '<div class="o-empty up">Услуг пока нет</div>'}</div>`;
  }
  /* рисунки иконок услуг сдвинуты в своей сетке 24×24 — ставим каждую по центру контура; мерить можно только на видимом экране */
  function центрИконок(){ document.querySelectorAll('.sv .ico svg:not([data-c])').forEach(s=>{ const b=s.getBBox(); if(!b.width) return;
    const cx=b.x+b.width/2, cy=b.y+b.height/2; s.setAttribute('viewBox',`${(cx-12).toFixed(2)} ${(cy-12).toFixed(2)} 24 24`); s.dataset.c=1; }); }

  /* ---------- Работы: как в розовом + сводка дня ---------- */
  const маржаИтог=list=>{ const mw=list.filter(margCounted); return mw.length? {м:mw.reduce((s,w)=>s+w.маржа,0), в:mw.reduce((s,w)=>s+w.цена,0)} : null; };
  function карточкаРаботы(w){
    const мн=margCounted(w), pct=w.цена?Math.round(w.маржа/w.цена*100):0, плохо=мн&&margLevel(w.маржа,w.цена).b!=='g';
    return `<div class="wk up" role="button" tabindex="0" data-w="${w.id}">
      <div class="hd"><span class="ico" aria-hidden="true">${svcSvg(sById(w.услуга_id))}</span><span class="nm">${esc(w.услуга_назв)}</span>
        <button type="button" class="del" data-del="${w.id}" aria-label="Удалить работу">${КОРЗИНА}</button></div>
      <div class="ft"><span><i>Себестоимость</i>${мн?`<b>${руб(w.себестоимость||0)}</b>`:'<b class="na">не считались</b>'}</span>
        <span><i>Чек</i><b>${руб(w.цена)}</b></span>
        <span><i>Маржа</i>${мн?`<b class="${плохо?'warn':''}">${минус(pct)} %</b>`:'<b class="na">—</b>'}</span></div></div>`;
  }
  function работы(){
    const all=DB.works.filter(w=>inPeriod(w.дата,_wPeriod)).sort((a,b)=>b.дата.localeCompare(a.дата));
    const выр=all.reduce((s,w)=>s+w.цена,0), мг=маржаИтог(all);
    let h=`<h1 class="sr">Работы</h1>`+период('works',_wPeriod);
    h+=`<div class="msum up mid"><div><span class="cap">Выручка</span><b>${руб(выр)}</b></div><div><span class="cap">Маржа</span><b>${мг?(мг.м<0?'−':'')+руб(Math.abs(мг.м)):'—'}</b></div></div>`;
    if(!all.length) return h+'<div class="empty-w up">За этот период работ нет</div>';
    const дни={}; all.forEach(w=>(дни[w.дата]=дни[w.дата]||[]).push(w));
    Object.keys(дни).sort((a,b)=>b.localeCompare(a)).forEach(d=>{ const list=дни[d], м=маржаИтог(list);
      h+=`<section aria-label="${fmtDateFull(d)}"><div class="day up"><div><span class="cap">${fmtDateFull(d)}</span>
        <div class="c">${list.length} ${plural(list.length,'работа','работы','работ')}</div></div>
        <div class="r"><b>${руб(list.reduce((s,w)=>s+w.цена,0))}</b>${м?`<span class="${м.м<0?'warn':''}">маржа ${м.м<0?'−':''}${Math.round(Math.abs(м.м)).toLocaleString('ru-RU')} ₽</span>`:''}</div></div>
        ${list.map(карточкаРаботы).join('')}</section>`; });
    return h+'<div style="height:64px"></div>';
  }
  /* подробности работы — своя раскладка (материалы с цветом, итог) в общей шторке; кнопки — функции приложения */
  function работа(id){
    const w=DB.works.find(x=>x.id===id); if(!w) return; const мн=margCounted(w);
    const шаги=(w.шаги||[]).map(s=>{ const m=mById(s.материал_id), ox=s.оксид_id?mById(s.оксид_id):null;
      return `<div class="kv">${m?`<span class="dot" style="${vars(цвет(m))}"></span>`:''}<span class="k">${esc(m?m.название:(s.название||'материал'))}${ox?`<small>${esc(ox.название)} · ${fmtG(s.факт_оксида)} г</small>`:''}</span><b>${fmtG(s.факт_граммы)}<small>г</small></b></div>`; }).join('');
    // название с брендом из снимка («Шампунь Classic · Sorbet Lab»), граммы — строкой ниже, как у материалов
    const нормы=(w.нормы||[]).map(n=>`<div class="kv"><span class="k">${esc(n.название)}${n.бренд?' · '+esc(n.бренд):''}${n.ед==='раб'?'':`<small>${fmtG(n.кол)} ${ЕД[n.ед]}</small>`}</span><b>${руб(нормаСумма(n))}</b></div>`).join('');
    const pct=w.цена?Math.round(w.маржа/w.цена*100):0, плохо=мн&&margLevel(w.маржа,w.цена).b!=='g';
    openSheet(esc(w.услуга_назв), `<p class="cap">${fmtDateFull(w.дата)}${w.без_склада?' · внесена задним числом':''}</p>
      ${w.формула?`<div class="blk"><span class="lab">Формула</span><p>${esc(w.формула)}</p></div>`:''}
      ${шаги?`<p class="lab ttl">Материалы</p><div class="blk" style="margin-top:6px">${шаги}</div>`:''}
      ${нормы?`<p class="lab ttl">Нормы расхода</p><div class="blk" style="margin-top:6px">${нормы}</div>`:''}
      <div class="blk" style="margin-top:16px">${w.остаток_смеси_г?`<div class="kv"><span class="k">Остаток смеси в отход</span><b>${fmtG(w.остаток_смеси_г)}<small>г</small></b></div>`:''}
        <div class="kv"><span class="k">Чек</span><b>${руб(w.цена)}</b></div>
        ${мн?`<div class="kv"><span class="k">Себестоимость</span><b>${руб(w.себестоимость||0)}</b></div>
        <div class="kv"><span class="k">Маржа</span><b class="${плохо?'warn':''}">${w.маржа<0?'−':''}${руб(Math.abs(w.маржа))} · ${минус(pct)} %</b></div>`
        :`<div class="kv"><span class="k">Маржа не считается — работа до ${fmtDay(DB._маржа_с)}</span></div>`}</div>
      ${w.шаги&&w.шаги.length?`<button type="button" class="btn soft" style="margin-top:16px" onclick="copyRecipe('${id}')">Скопировать рецепт</button>`:''}`,
      [`<button type="button" class="btn danger wauto" onclick="delWork('${id}')" aria-label="Удалить работу">${КОРЗИНА}</button>`,
       `<button type="button" class="btn ghost" onclick="editWork('${id}')">Изменить</button>`]);
  }

  /* ---------- Расход ---------- */
  function расход(){
    const list=(DB.expenses||[]).filter(e=>inPeriod(e.дата,_expPeriod)).sort((a,b)=>b.дата.localeCompare(a.дата));
    const итог=list.reduce((s,e)=>s+(e.сумма||0),0), обор=DB.equipment||[];
    let h=`<h1 class="sr">Расход</h1>`+период('expenses',_expPeriod);
    h+=`<div class="esum up mid"><span class="cap">Расход за период</span><b>${руб(итог)}</b></div>`;
    h+=`<button type="button" class="eq up" data-eq><span class="ico" aria-hidden="true">${КЛЮЧ}</span>
      <span style="min-width:0"><div class="t">Оборудование</div><div class="s">${обор.length} ${plural(обор.length,'позиция','позиции','позиций')} · вложено <b>${руб(equipTotal())}</b></div></span>${ВПРАВО}</button>`;
    if(!list.length) return h+'<div class="empty-w up">За этот период трат нет</div>';
    const дни={}; list.forEach(e=>(дни[e.дата]=дни[e.дата]||[]).push(e));
    Object.keys(дни).sort((a,b)=>b.localeCompare(a)).forEach(d=>{ const it=дни[d];
      h+=`<section aria-label="${fmtDateFull(d)}"><div class="eday"><span class="cap">${fmtDateFull(d)}</span><b>${руб(it.reduce((s,e)=>s+e.сумма,0))}</b></div>
        ${it.map(e=>{ const авто=e.категория==='материалы'&&e.материал_id;   // закупку со склада правят приходом, как в розовом
          return `<div class="ex up"${авто?'':` role="button" tabindex="0" data-xedit="${e.id}"`}><span style="min-width:0"><div class="t">${esc(e.заметка||EXP_CATS[e.категория]||'Расход')}</div>
            <div class="c">${esc(EXP_CATS[e.категория]||e.категория)}${авто?' · со склада':''}</div></span>
            <span class="sm"><b>${руб(e.сумма)}</b></span><button type="button" class="del" data-xdel="${e.id}" aria-label="Удалить расход">${КОРЗИНА}</button></div>`; }).join('')}</section>`; });
    return h+'<div style="height:64px"></div>';
  }

  /* ---------- Отчёт: как в розовом; сумма склада — в итогах за всё время ---------- */
  const kv=(k,v,cls='')=>`<div class="kv"><span class="k">${k}</span><b class="${cls}">${v}</b></div>`;
  function отчёт(){
    const works=DB.works.filter(w=>inPeriod(w.дата,_repPeriod)), exps=(DB.expenses||[]).filter(e=>inPeriod(e.дата,_repPeriod));
    const св=сводкаПериода(works, exps);   // report.js — те же числа, что в розовом
    const мин=v=>(v<0?'−':'')+руб(Math.abs(v));
    let h=`<h1 class="sr">Отчёт</h1>`+период('report',_repPeriod);
    // верхний блок — по макету «Отчёт 2.0» (13.12); расход за период целиком — в категориях ниже
    h+=`<div class="up mid hero2"><span class="cap">Выручка</span><b class="big">${руб(св.выручка)}</b>
      <div class="two"><div><span class="cap">Прибыль</span><b class="${св.прибыль<0?'warn':''}">${мин(св.прибыль)}</b></div>
        <div><span class="cap">Маржа</span>${св.маржа==null?'<b>—</b>'
          :`<b class="${св.маржа<0?'warn':''}">${(св.маржа<0?'−':'')+Math.round(Math.abs(св.маржа)).toLocaleString('ru-RU')}<small>₽ · ${минус(св.маржаПроц)}%</small></b>`}${св.маржаС?`<span class="cap mfrom">по работам с&nbsp;${fmtDay(св.маржаС).replace(' ','&nbsp;')}</span>`:''}</div></div>
      <div class="four"><div><span>Работ</span><b>${св.работ}</b></div><div><span>Часов</span><b>${св.часов.toLocaleString('ru-RU')}<small>ч</small></b></div>
        <div><span>Ср. чек</span><b>${руб(св.срЧек)}</b></div><div><span>В час</span><b>${Math.round(св.вЧас).toLocaleString('ru-RU')}<small>₽/ч</small></b></div></div></div>`;
    const поКат={}; exps.forEach(e=>поКат[e.категория]=(поКат[e.категория]||0)+(e.сумма||0));
    const кк=EXP_CAT_KEYS.filter(k=>поКат[k]).sort((a,b)=>поКат[b]-поКат[a]);
    if(кк.length) h+=`<div class="rt"><span class="cap">Расход по категориям</span></div><div class="rk up">${кк.map(k=>kv(EXP_CATS[k],руб(поКат[k]))).join('')}</div>`;
    // выручка по месяцам — за всё время, последние 8 (месяцыОтчёта, report.js); одна серия — один тон,
    // выбранный — акцентом, лучший столбик — как остальные (назван строкой под графиком); под месяцем — прибыль месяца
    const мес=месяцыОтчёта(DB.works, DB.expenses||[], выбранныйМесяц(_repPeriod));
    if(мес.length>=2){ const max=Math.max(...мес.map(m=>m.выручка))||1, best=мес.find(m=>m.лучший), мн=m=>MONTHS_SHORT[+m.ключ.slice(5)-1];
      h+=`<div class="rt"><span class="cap">Выручка по месяцам</span></div><div class="mb up" role="img" aria-label="Выручка и прибыль по месяцам: ${мес.map(m=>мн(m)+' '+Math.round(m.выручка).toLocaleString('ru-RU')+' ₽, прибыль '+минус(Math.round(m.прибыль).toLocaleString('ru-RU'))+' ₽').join('; ')}">
        <div class="bars">${мес.map(m=>`<div class="bar${m.текущий?' cur':''}"><span class="v">${кКратко(m.выручка)}</span><span class="col" style="height:${Math.max(4,Math.round(m.выручка/max*100))}%"></span></div>`).join('')}</div>
        <div class="base"></div><div class="lbl">${мес.map(m=>`<span>${мн(m)}</span>`).join('')}</div>
        <div class="lbl pr">${мес.map(m=>`<span${m.прибыль<0?' class="warn"':''}>${кКратко(m.прибыль,true)}</span>`).join('')}</div>
        <div class="best-l">Лучший месяц: <b>${мн(best)} ${best.ключ.slice(0,4)}</b> · ${Math.round(best.выручка).toLocaleString('ru-RU')} ₽</div></div>`; }
    // материалы за период (топМатериалов, report.js): справа — деньги по всем материалам (суммаМатериалов); оксиды — серой полосой
    const топ=топМатериалов(works, _repMat);
    if(топ.length){ const поР=_repMat==='руб', max=Math.max(...топ.map(o=>поР?o.руб:o.г))||1;
      h+=`<div class="rt"><span class="cap">Материалы ${заПериод(_repPeriod)}</span><b class="rtv">${руб(суммаМатериалов(works))}</b></div>
        <div class="seg in seg-sm" role="group" aria-label="Материалы">${[['г','по граммам'],['руб','по деньгам']].map(([k,l])=>`<button type="button" data-rm="${k}" class="${_repMat===k?'up':''}" aria-pressed="${_repMat===k}">${l}</button>`).join('')}</div>
        <div class="rk up mats">${топ.map(o=>{ const г=`${fmtG(o.г)} г`, р=`${o.руб.toLocaleString('ru-RU')} ₽`;
          return `<div class="mrow${o.оксид?' ox':''}"><div class="l"><span class="n">${esc(o.название)}</span><span class="r"><b>${поР?р:г}</b> · ${поР?г:р}</span></div><div class="trk in"><i style="width:${Math.max(2,Math.round((поР?o.руб:o.г)/max*100))}%"></i></div></div>`; }).join('')}</div>`; }
    // загрузка по дням недели (загрузкаПоДням, report.js): над столбиком часы, под днём число работ;
    // день с наибольшими часами — акцентом
    if(works.length){ const з=загрузкаПоДням(works), maxH=Math.max(...з.дни.map(d=>d.часов))||1, ч=v=>v?fmtG(v)+' ч':'—';
      h+=`<div class="rt"><span class="cap">Загрузка ${вПериод(_repPeriod)}</span><b class="rtv">${fmtG(з.часов)}<small>ч</small></b></div><div class="mb up" role="img" aria-label="Загрузка по дням недели: ${з.дни.map((d,i)=>ДНИ_НЕДЕЛИ[i]+' '+d.работ+' '+plural(d.работ,'работа','работы','работ')+(d.часов?', '+ч(d.часов):'')).join('; ')}">
        <div class="bars">${з.дни.map((d,i)=>`<div class="bar${i===з.максимум?' cur':''}"><span class="v">${ч(d.часов)}</span><span class="col" style="height:${d.часов?Math.max(4,Math.round(d.часов/maxH*100)):2}%"></span></div>`).join('')}</div>
        <div class="base"></div><div class="lbl">${ДНИ_НЕДЕЛИ.map(d=>`<span>${d}</span>`).join('')}</div>
        <div class="lbl pr">${з.дни.map(d=>`<span>${d.работ}</span>`).join('')}</div></div>`; }
    const bs={}; works.forEach(w=>{ const o=bs[w.услуга_назв]=bs[w.услуга_назв]||{n:0,rev:0,marg:0,mn:0,mRev:0}; o.n++; o.rev+=w.цена; if(margCounted(w)){ o.mn++; o.mRev+=w.цена; o.marg+=(w.маржа||0); } });
    const ks=Object.keys(bs);
    if(ks.length){ const byRev=[...ks].sort((a,b)=>bs[b].rev-bs[a].rev), часто=[...ks].sort((a,b)=>bs[b].n-bs[a].n)[0], maxR=bs[byRev[0]].rev||1;
      h+=`<div class="rt"><span class="cap">По услугам</span></div><p class="rnote">Больше всех приносит: <b>${esc(byRev[0])}</b> · чаще всего: <b>${esc(часто)}</b></p>`;
      h+=byRev.map(k=>{ const o=bs[k], rp=o.mRev?Math.round(o.marg/o.mRev*100):0, плохо=o.mn&&margLevel(o.marg,o.mRev).b!=='g';
        return `<div class="rsv up"><div class="row1"><span style="min-width:0"><div class="t">${esc(k)}</div><div class="s">${o.n} ${plural(o.n,'работа','работы','работ')} · ср. чек ${money(o.rev/o.n)}</div></span>
          <span class="r"><b>${руб(o.rev)}</b>${o.mn?`<span class="${плохо?'warn':''}">маржа ${минус(rp)} %</span>`:''}</span></div>
          <div class="trk in"><i style="width:${Math.max(4,Math.round(o.rev/maxR*100))}%"></i></div></div>`; }).join('');
    } else h+='<div class="empty-w up">За период работ нет</div>';
    const allRev=DB.works.reduce((s,w)=>s+w.цена,0), allSp=(DB.expenses||[]).reduce((s,e)=>s+(e.сумма||0),0);
    const matSp=(DB.expenses||[]).filter(e=>e.категория==='материалы').reduce((s,e)=>s+e.сумма,0);
    const склад=DB.materials.reduce((s,m)=>s+m.остаток_г*gpr(m),0);
    h+=`<div class="rt"><span class="cap">Итоги за всё время</span></div><div class="rk up">${kv('Общая выручка',руб(allRev))}${kv('Общий расход',руб(allSp))}${kv('Из них закуп материалов',руб(matSp))}
      ${kv('Прибыль (касса)',(allRev-allSp<0?'−':'')+руб(Math.abs(allRev-allSp)),allRev-allSp<0?'warn':'')}${kv('Склад на сумму',руб(склад))}${kv('Вложено в оборудование',руб(equipTotal()))}</div>`;
    const вМинус=works.filter(margCounted).filter(w=>w.маржа<0).length; let wg=0, wr=0;
    works.forEach(w=>{ if(!w.остаток_смеси_г) return; let g=0,c=0; (w.шаги||[]).forEach(st=>{ const m=mById(st.материал_id); if(m){ g+=st.факт_граммы; c+=st.факт_граммы*gpr(m);
      const ox=st.оксид_id?mById(st.оксид_id):null; if(ox){ g+=st.факт_оксида; c+=st.факт_оксида*gpr(ox); } } }); if(g>0){ wg+=w.остаток_смеси_г; wr+=w.остаток_смеси_г/g*c; } });
    if(вМинус||wg) h+=`<div class="rt"><span class="cap">Внимание</span></div><div class="rk up">${kv('Работы в минус',вМинус?String(вМинус):'нет',вМинус?'warn':'')}${kv('Смесь в отход',fmtG(wg)+'<small>г</small> · '+Math.round(wr).toLocaleString('ru-RU')+'<small>₽</small>')}</div>`;
    return h+'<div style="height:24px"></div>';
  }

  /* ---------- Настройки: как в розовом, первой строкой — оформление ---------- */
  const ик=k=>`<span class="ico" aria-hidden="true">${svg(ИК[k])}</span>`;
  const строка=(k,t,v,act,cls='')=>`<button type="button" class="srow ${cls}" data-act="${act}">${ик(k)}<span class="t">${t}</span>${v!=null?`<span class="v">${v}</span>`:''}${cls?'':ВПРАВО}</button>`;
  function настройки(){
    const пп=DB.поставщики||[], нн=(DB.нормы||[]).length, тек=оформление();
    return `<h1 class="set-t">Настройки</h1>
      <div class="sg up"><div class="srow theme">${ик('theme')}<span class="t">Оформление</span>
        <div class="seg in" role="group" aria-label="Оформление">${Object.entries(ОФОРМЛЕНИЯ).map(([k,t])=>`<button type="button" data-tema="${k}" class="${тек===k?'up':''}" aria-pressed="${тек===k}">${t}</button>`).join('')}</div></div></div>
      <div class="sg up">${строка('order','Поставщики',пп.length?esc(пп.map(p=>p.название).join(', ')):'нет','поставщикиSheet')}${строка('care','Нормы расхода',нн+' '+plural(нн,'строка','строки','строк'),'нормыSheet')}${строка('dict','Словарь',словарьКратко(),'словарьSheet')}${строка('mic','Тест голоса',null,'голос')}</div>
      <div class="sg up">${строка('cloud','Сервер',syncStatusShort(),'серверSheet')}${строка('archive','Резервная копия',backupShort(),'копияSheet')}</div>
      <div class="sg up">${строка('trash','Удалить все данные',null,'resetData','danger')}</div>
      <p class="sver" data-act="размерыЭкрана">Сборка ${APP_BUILD}</p>
      <input id="backupFile" type="file" accept=".json,application/json" style="display:none" onchange="importBackup(this)">`;
  }

  /* ---------- маршрутизация ---------- */
  const ЭКРАНЫ={stock:склад, services:услуги, works:работы, expenses:расход, report:отчёт, settings:настройки};
  function кнопкиВнизу(tab){
    if(tab==='stock' && !DB.materials.length) return '';   // пустой склад: кнопки на самом экране
    if(tab==='stock') return `<div class="fab-st"><button class="addsvc up mid" type="button" onclick="складСпискомSheet()">${ПРИХОД}Приход</button></div>`;
    if(tab==='services') return `<button class="addsvc up mid" type="button" onclick="editService()">${ПЛЮС}Новая услуга</button>`;
    if(tab==='works') return `<button class="addsvc up mid" type="button" onclick="newWork()">${ПЛЮС}Работа</button>`;
    if(tab==='expenses') return `<button class="addsvc up mid" type="button" onclick="editExpense()">${ПЛЮС}Добавить расход</button>`;
    return '';
  }
  function послеОтрисовки(tab){
    if(tab==='stock') полкиСклада(); else document.getElementById('rail').hidden=true;
    if(tab==='services') центрИконок();
  }
  function перерисоватьЭкран(){ const y=window.scrollY; document.getElementById('view').innerHTML=ЭКРАНЫ[TAB](); послеОтрисовки(TAB); window.scrollTo(0,y); }
  let доНастроек='stock';
  function go(tab){
    if(!ЭКРАНЫ[tab]) tab='stock';
    if(tab!=='settings') доНастроек=tab;
    TAB=tab;
    document.getElementById('oDate').textContent=ДАТА();
    document.getElementById('gearBtn').classList.toggle('on', tab==='settings');
    document.getElementById('view').innerHTML=ЭКРАНЫ[tab]();
    document.getElementById('fabWrap').innerHTML=кнопкиВнизу(tab);
    докНа(tab);
    window.scrollTo(0,0);
    послеОтрисовки(tab);
  }

  /* ---------- меню «плавающая выемка»: кружок прыгает к нажатой вкладке ---------- */
  let dock, puck;
  const тихо=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const кКнопке=b=>{ const r=b.getBoundingClientRect(), d=dock.getBoundingClientRect(); dock.style.setProperty('--x',(r.left-d.left+r.width/2)+'px'); };
  const иконка=b=>b.querySelector('svg').outerHTML;
  /* без прыжка: вкладку сменил код (после сохранения) или первая отрисовка; настройки меню не трогают */
  function докНа(tab){ if(tab==='settings') return; const b=dock.querySelector(`[data-tab="${tab}"]`); if(!b) return;
    if(b.getAttribute('aria-current')==='page') return;
    dock.querySelectorAll('button').forEach(x=>x.removeAttribute('aria-current')); b.setAttribute('aria-current','page'); кКнопке(b); puck.innerHTML=иконка(b); }
  function прыжок(b){
    dock.querySelectorAll('button').forEach(x=>x.removeAttribute('aria-current')); b.setAttribute('aria-current','page'); кКнопке(b);
    if(тихо()){ puck.innerHTML=иконка(b); return; }
    const T=460;
    /* по дуге: взлёт с замедлением, падение с ускорением, при посадке — лёгкое приплющивание */
    puck.animate([
      {transform:'translateY(0) scale(1)',easing:'cubic-bezier(.2,.7,.3,1)'},
      {transform:'translateY(-17px) scale(1.04)',offset:.46,easing:'cubic-bezier(.6,0,.9,.4)'},
      {transform:'translateY(0) scale(1.1,.88)',offset:.8,easing:'ease-out'},
      {transform:'translateY(0) scale(1)'}],{duration:T});
    dock.animate([{'--nr':'24px'},{'--nr':'8px',offset:.45},{'--nr':'24px',offset:.85},{'--nr':'24px'}],{duration:T,easing:'ease-in-out'});
    const old=puck.firstElementChild;
    if(old) old.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.6)'}],{duration:T*.4,easing:'ease-in',fill:'forwards'});
    setTimeout(()=>{ puck.innerHTML=иконка(b); puck.firstElementChild.animate([{opacity:0,transform:'scale(.6)'},{opacity:1,transform:'scale(1)'}],{duration:T*.5,easing:'ease-out'}); }, T*.42);
  }
  function докСтарт(){ const b=dock.querySelector('[aria-current="page"]')||dock.querySelector('button'); dock.style.transition='none'; кКнопке(b); puck.innerHTML=иконка(b); dock.offsetWidth; dock.style.transition=''; }

  /* ---------- круги на воде: от кнопки настроек, сверху густо, книзу на нет ---------- */
  function кольца(){ const s=document.getElementById('foam'); if(!s||!отлив()) return; const dark=document.documentElement.dataset.theme==='dark';
    const W=Math.round(s.getBoundingClientRect().width)||390, H=Math.round(s.getBoundingClientRect().height)||844;
    s.setAttribute('viewBox',`0 0 ${W} ${H}`); s.setAttribute('preserveAspectRatio','none');
    const cx=W*.86, cy=52; let d='';
    for(let r=dark?20:22;r<H*1.1;r+=dark?9+r*.012:16+r*.02){ d+=`<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}"/>`; }
    s.innerHTML=`<defs><filter id="fb" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${dark?.4:.55}"/></filter>
      <radialGradient id="sheen" cx="${cx}" cy="${cy}" r="${H*.75}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".5" stop-color="#fff" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="fm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".28" stop-color="#fff"/><stop offset=".72" stop-color="#000"/></linearGradient>
      <mask id="mk"><rect width="${W}" height="${H}" fill="url(#fm)"/></mask></defs>
      <g mask="url(#mk)" filter="url(#fb)" fill="none" stroke-linecap="round">${dark
        ? `<rect width="${W}" height="${H}" fill="url(#sheen)"/><g stroke="#000" stroke-opacity=".42" stroke-width=".9" transform="translate(-.5,-.5)">${d}</g><g stroke="#fff" stroke-opacity=".09" stroke-width=".9" transform="translate(.6,.7)">${d}</g>`
        : `<g style="stroke:var(--ink)" stroke-opacity=".15" stroke-width="1.1" transform="translate(-.7,-.7)">${d}</g><g stroke="#fff" stroke-opacity=".95" stroke-width="1.3" transform="translate(.8,.9)">${d}</g>`}</g>`; }

  /* ---------- эмодзи в окнах: в «Отливе» значков-картинок нет (регулярка — вверху файла) ---------- */
  function безЭмодзи(root){ if(!root||!отлив()) return;
    root.querySelectorAll('button,.btn,.iconbtn').forEach(b=>{ if(b.textContent.trim()==='🗑'){ b.innerHTML=КОРЗИНА; if(!b.getAttribute('aria-label')) b.setAttribute('aria-label','Удалить'); } });
    const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT); let n; while((n=w.nextNode())){ const t=безЭмодзиТекст(n.nodeValue); if(t!==n.nodeValue) n.nodeValue=t; } }

  /* ---------- применить оформление ---------- */
  /* строка состояния iPhone: светлое — белым (#F6F4F0 iOS показывала серым), тёмное — темнее фона, как
     край экрана. Те же цвета — во встроенном скрипте в <head> index.html: он красит ещё до первой отрисовки */
  const ЦВЕТ_ПАНЕЛИ={pink:'#a9857b', light:'#FFFFFF', dark:'#1B1C1F'};
  function применить(k, перерисовать=true){
    if(!ОФОРМЛЕНИЯ[k]) k='pink';
    localStorage.setItem(SKIN_KEY,k);
    const html=document.documentElement, о=k!=='pink';
    if(о) html.dataset.skin='otliv'; else delete html.dataset.skin;
    if(k==='dark') html.dataset.theme='dark'; else delete html.dataset.theme;
    document.getElementById('cssPink').disabled=о;
    document.getElementById('cssOtliv').disabled=!о;
    document.querySelector('meta[name=theme-color]').content=ЦВЕТ_ПАНЕЛИ[k];
    /* кольца и кружок меню меряют экран — только когда стили «Отлива» уже загружены, иначе размеры чужие */
    if(о){ const css=document.getElementById('cssOtliv'), готово=()=>requestAnimationFrame(()=>{ кольца(); докСтарт(); });
      let есть=false; try{ есть=!!(css.sheet&&css.sheet.cssRules.length); }catch(e){}
      if(есть) готово(); else css.addEventListener('load',готово,{once:true}); }
    if(перерисовать) window.go(TAB);
  }

  /* ---------- запуск: после load(), до первого go() ---------- */
  function старт(){
    dock=document.getElementById('dock'); puck=document.getElementById('puck');
    if(!localStorage.getItem(SKIN_KEY)) localStorage.setItem(SKIN_KEY, оформлениеПоУмолчанию(DB));
    const view=document.getElementById('view');
    /* все нажатия на экранах «Отлива» — здесь; у розового свои onclick в разметке */
    view.addEventListener('click',e=>{ if(!отлив()) return; const q=s=>e.target.closest(s); let el;
      if((el=q('[data-tema]'))) return применить(el.dataset.tema);
      if((el=q('[data-act]'))){ const a=el.dataset.act; if(a==='голос') location.href='voice-test.html'; else if(typeof window[a]==='function') window[a](); return; }
      if(q('#oOrder')) return открытьЗаказ();
      if(q('#oQx')){ _stockQuery=''; const i=document.getElementById('oQ'); i.value=''; i.focus(); document.getElementById('oQx').hidden=true; полкиСклада(); return; }
      if((el=q('[data-mat]'))) return matSheet(el.dataset.mat);
      if((el=q('.gh[data-g]'))){ _stockOpen[el.dataset.g]=!_stockOpen[el.dataset.g]; полкиСклада(); return; }
      if((el=q('[data-svc]'))) return svcSheet(el.dataset.svc);
      if((el=q('[data-rm]'))){ _repMat=el.dataset.rm; return перерисоватьЭкран(); }
      if((el=q('[data-p]'))){ const p=el.dataset.p; if(TAB==='works') _wPeriod=p; else if(TAB==='expenses') _expPeriod=p; else if(TAB==='report') _repPeriod=p; return перерисоватьЭкран(); }
      if((el=q('[data-m]'))){ const k=+el.dataset.m; if(_monthOff+k<=0){ _monthOff+=k; перерисоватьЭкран(); } return; }
      if((el=q('[data-del]'))) return delWork(el.dataset.del);
      if((el=q('[data-w]'))) return работа(el.dataset.w);
      if(q('[data-eq]')) return equipSheet();
      if((el=q('[data-xdel]'))) return delExpense(el.dataset.xdel);
      if((el=q('[data-xedit]'))) return editExpense(el.dataset.xedit);
    });
    view.addEventListener('keydown',e=>{ if(!отлив()||(e.key!=='Enter'&&e.key!==' ')) return; const el=e.target;
      if(el.dataset&&el.dataset.w){ e.preventDefault(); работа(el.dataset.w); } else if(el.dataset&&el.dataset.xedit){ e.preventDefault(); editExpense(el.dataset.xedit); } });
    view.addEventListener('input',e=>{ if(!отлив()||e.target.id!=='oQ') return; _stockQuery=e.target.value; document.getElementById('oQx').hidden=!_stockQuery; полкиСклада(); });
    dock.addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b||b.getAttribute('aria-current')==='page'&&TAB===b.dataset.tab) return;
      if(b.getAttribute('aria-current')!=='page') прыжок(b); window.go(b.dataset.tab); });
    document.getElementById('rail').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; const sec=document.getElementById('s-'+b.dataset.id); if(sec) window.scrollTo({top:sec.offsetTop-8,behavior:'smooth'}); });
    addEventListener('scroll',()=>{ if(отлив()&&TAB==='stock') отметь(); },{passive:true});
    addEventListener('resize',()=>{ if(отлив()){ кольца(); докСтарт(); вместитьНазвания(document.getElementById('shelf')); } });
    // шрифт Onest грузится после первой отрисовки (font-display:swap) — названия меряем ещё раз
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>{ if(отлив()) вместитьНазвания(document.getElementById('shelf')); });
    /* шестерёнка в «Отливе» — туда и обратно; в розовом как была */
    document.getElementById('gearBtn').onclick=()=>{ if(отлив() && TAB==='settings') window.go(доНастроек); else window.go('settings'); };
    /* окна приложения общие: в «Отливе» каждое открывается с начала и без эмодзи */
    const _open=window.openSheet, _confirm=window.confirmDo, _toast=window.toast;
    window.openSheet=function(t,b,f){ _open(t,b,f); if(отлив()){ document.getElementById('sheetBody').scrollTop=0; безЭмодзи(document.getElementById('sheet')); } };
    window.confirmDo=function(m,cb,y,мирно){ _confirm(m,cb,y,мирно); безЭмодзи(document.querySelector('.confirm')); };
    window.toast=function(m){ _toast(отлив()?безЭмодзиТекст(String(m)).trim():m); };
    /* мастер работы и приход перерисовывают куски окна сами — чистим и после них */
    [document.getElementById('sheet'),document.querySelector('.confirm')].forEach(el=>{ let идёт=false;
      new MutationObserver(()=>{ if(идёт||!отлив()) return; идёт=true; безЭмодзи(el); идёт=false; }).observe(el,{childList:true,subtree:true}); });
    применить(оформление(), false);
  }

  return { старт, применить, go, работа };
})();
