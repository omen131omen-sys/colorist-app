/* ==================== ЦЕХ «СКЛАД» ====================
   Экран Склад: группы материалов, поиск, карточка, приход одной позиции,
   приход списком, список «Заказать», создание/правка материалов.
   Подробно: docs/workshops/stock.md */

/* ==================== СКЛАД ==================== */
const ICN_ALERT='<path d="M12 3.6 2.6 20h18.8Z"/><path d="M12 10v4.2"/><path d="M12 17.2h.01"/>';
function alertChip(b, icon, title, sub, action){
  const c = b==='r'?'var(--red)':b==='a'?'var(--amber)':'var(--green)';
  const bg = b==='r'?'var(--red-soft)':b==='a'?'var(--amber-soft)':'var(--green-soft)';
  return `<div class="alert-chip${action?' tap':''}" style="background:${bg}"${action?` onclick="${action}"`:''}>
    <span class="ac-ic" style="color:${c}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></span>
    <div class="grow" style="min-width:0">
      <div class="ac-t" style="color:${c}">${title}</div>
      <div class="xs muted ell">${sub}</div>
    </div>
  </div>`;
}
function stockState(m){
  const r = m.остаток_г, min = m.мин_остаток_г;
  if(r <= min) return {cls:'low', badge:'r', txt:'Мало'};
  if(r <= min*1.5) return {cls:'warn', badge:'a', txt:'Заканчивается'};
  return {cls:'', badge:'g', txt:'В норме'};
}
let _stockQuery='';
function matCardHtml(m){
  const st = stockState(m);
  const pct = Math.max(4, Math.min(100, m.остаток_г/(m.нетто_г)*100));
  return `<div class="card tap gcard" onclick="matSheet('${m.id}')">
    <div class="title ell" style="font-size:13.5px;line-height:1.25">${esc(m.название)}</div>
    <div class="xs muted ell" style="margin-top:2px">${esc(m.бренд)}</div>
    <div class="bar ${st.cls}" style="margin-top:8px"><i style="width:${pct}%"></i></div>
    <div class="row between" style="margin-top:6px">
      <span class="mono"><b style="font-size:15px">${fmtG(m.остаток_г)}</b> <span class="xs muted">г</span></span>
      ${st.badge!=='g'?`<span class="badge ${st.badge}" style="padding:2px 7px">${st.txt}</span>`:`<span class="xs muted">${money1(gpr(m))}/г</span>`}
    </div>
  </div>`;
}
function onStockSearch(el){ _stockQuery=el.value; document.getElementById('sbClear').style.display=el.value?'':'none'; document.getElementById('stockBody').innerHTML=renderStockBody(); }
function clearStockSearch(){ _stockQuery=''; const i=document.getElementById('stockSearch'); if(i){i.value='';i.focus();} document.getElementById('sbClear').style.display='none'; document.getElementById('stockBody').innerHTML=renderStockBody(); }
function renderStock(){
  const searchBox=`<div class="searchbar">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
    <input id="stockSearch" placeholder="Найти оттенок, бренд…" value="${esc(_stockQuery)}" oninput="onStockSearch(this)">
    <button class="sb-clear" id="sbClear" onclick="clearStockSearch()" style="${_stockQuery?'':'display:none'}">✕</button>
  </div>`;
  return searchBox + `<div id="stockBody">${renderStockBody()}</div>`;
}
/* Группы Склада по порядку. По нему же sortMats ставит типы в общих списках. */
const ГРУППЫ_СКЛАДА = [
  {k:'краска', ic:'🎨'}, {k:'оксид', ic:'🧪'}, {k:'пудра', ic:'✨'}, {k:'смывка', ic:'🧴'}, {k:'уход', ic:'💆'}, {k:'химия', ic:'🌀'},
].map(g=>({...g, title:TYPE[g.k]}));
/* Порядок на складе. Сначала тип — как группы Склада, неизвестный тип в конце: в общем списке
   (выпадашка материала, поиск) иначе «Оксид 1.5%» по коду «1.5» вставал к краскам первого уровня.
   Внутри типа краски — как в палитре: уровень от светлого к тёмному (10→1), корректоры 0.xx
   в конце; внутри уровня тон по возрастанию (6.0, 6.1, 6.2, 6.21, 6.32, 6.4).
   Оксиды — по проценту от слабого к сильному. Остальное — по алфавиту. */
function _типПоряд(t){ const i=ГРУППЫ_СКЛАДА.findIndex(g=>g.k===t); return i<0 ? ГРУППЫ_СКЛАДА.length : i; }
function sortMats(list){
  return list.slice().sort((a,b)=>{
    const ta=_типПоряд(a.тип), tb=_типПоряд(b.тип);
    if(ta!==tb) return ta-tb;
    if(a.тип==='оксид' && b.тип==='оксид'){
      const pa=parseFloat(процентМатериала(a)), pb=parseFloat(процентМатериала(b));
      if(isFinite(pa) && isFinite(pb) && pa!==pb) return pa-pb;
      return a.название.localeCompare(b.название,'ru');
    }
    const ca=номерМатериала(a), cb=номерМатериала(b);
    if(ca && cb){
      // уровень 7N — 7, как у 7.1; у BBC18 уровня нет — ниже всех уровней (раньше '7N'.split дал бы NaN)
      const na=частиНомера(ca), nb=частиНомера(cb);
      const la=na.ур==null ? -1 : na.ур, lb=nb.ур==null ? -1 : nb.ур, ta=na.тон, tb=nb.тон;
      if(la!==lb) return lb-la;                  // уровень: 10 → 1, ноль-корректоры сами уедут вниз
      if(ta!==tb) return ta<tb?-1:1;             // тон как строка: 2 < 21 < 32 < 4
      return a.название.localeCompare(b.название,'ru');
    }
    if(ca && !cb) return -1;                     // с кодом — выше
    if(!ca && cb) return 1;
    return a.название.localeCompare(b.название,'ru');
  });
}
function renderStockBody(){
  const q=_stockQuery.trim().toLowerCase();
  if(q){
    const mm=sortMats(DB.materials.filter(m=>(m.название+' '+m.бренд+' '+(TYPE[m.тип]||'')).toLowerCase().includes(q)));
    if(!mm.length) return `<div class="empty"><div class="em">🔍</div><div class="sm">Ничего не найдено по «${esc(_stockQuery)}»</div></div>`;
    return `<div class="sm muted" style="margin:2px 2px 8px">Найдено: ${mm.length}</div><div class="mgrid">${mm.map(matCardHtml).join('')}</div>`;
  }
  const low = DB.materials.filter(m=>m.остаток_г<=m.мин_остаток_г).length;
  let h = '';
  // Компактные уведомления в один ряд.
  const alerts=[];
  if(low>0) alerts.push(alertChip('r', ICN_ALERT, `${low} на исходе`, 'открыть список', "открытьЗаказ()"));
  // Резервное копирование живёт в Настройках — на Складе не мозолит.
  if(alerts.length) h += `<div class="alerts">${alerts.join('')}</div>`;
  ГРУППЫ_СКЛАДА.forEach(g=>{
    const items = sortMats(DB.materials.filter(m=>m.тип===g.k));
    if(!items.length) return;
    const lowN = items.filter(m=>m.остаток_г<=m.мин_остаток_г).length;
    const open = !!_stockOpen[g.k];
    h += accHeader(g.k, g.ic, g.title, items.length, lowN, open);
    if(open) h += `<div class="mgrid">` + items.map(matCardHtml).join('') + `</div>`;
  });
  // пустой склад ведёт к делу: одной карточкой или всем списком из заметок
  if(!DB.materials.length) h += emptyBox('📦','Склад пуст', учётЖдётСервера()) + `<div class="row" style="gap:8px;justify-content:center">
    <button class="btn soft wauto" onclick="editMaterial()">Добавить материал</button>
    <button class="btn wauto" onclick="складСпискомSheet()">Завести списком</button></div>`;
  return h;
}

/* Учёт на телефоне пропал, сервер подключён, обмена ещё не было (SYNC_TAKE_KEY, sync.js): пустой
   Склад — не «всё удалили», а «ждём сервер». Статус вместо пустоты. */
function учётЖдётСервера(){
  return localStorage.getItem('colorist_sync_take') ? 'учёт на телефоне не найден — будет взят с сервера' : '';
}
function accHeader(k, ic, title, n, lowN, open){
  return `<div class="card tap acc" onclick="toggleStock('${k}')">
    <div class="row between">
      <div class="row" style="gap:11px">${gico(k)}<span class="title">${title}</span></div>
      <div class="row" style="gap:9px">
        ${lowN?`<span class="badge r">${lowN} мало</span>`:''}
        <span class="muted mono">${n}</span>
        <span style="display:inline-block;color:var(--muted);transition:transform .2s;${open?'transform:rotate(90deg)':''}">▸</span>
      </div>
    </div>
  </div>`;
}
let _stockOpen = {краска:true};
function toggleStock(k){
  _stockOpen[k]=!_stockOpen[k];
  const b=document.getElementById('stockBody'); if(b) b.innerHTML=renderStockBody();
}
/* Бренд к названию — но только если его там ещё нет (у оксидов он уже вшит). */
function withBrand(название, бренд){
  const br=(бренд||'').trim();
  if(!br || br==='—') return название;
  const key=br.toLowerCase().split(/\s+/)[0];
  return название.toLowerCase().includes(key) ? название : название+' · '+br;
}
/* «Заказать» (orderSheet) — в цехе «Заказ» (js/order.js): по поставщикам, с отправкой в мессенджер. */
function matSheet(id){
  const m = mById(id);
  const st = stockState(m);
  openSheet(esc(m.название), `
    <div class="card">
      <div class="kv"><span class="k">Бренд</span><span class="v">${esc(m.бренд)}</span></div>
      <div class="kv"><span class="k">Тип</span><span class="v">${esc(TYPE[m.тип]||m.тип)}</span></div>
      ${m.объём_мл?`<div class="kv"><span class="k">Объём упаковки</span><span class="v">${m.объём_мл} мл</span></div>`:''}
      <div class="kv"><span class="k">Вес полной упаковки</span><span class="v">${fmtG(m.нетто_г)} г</span></div>
      ${m.тара_г?`<div class="kv"><span class="k">Вес пустой тары</span><span class="v">${m.тара_г} г</span></div>`:''}
      <div class="kv"><span class="k">Цена упаковки</span><span class="v">${money(m.цена_упаковки)}</span></div>
      <div class="kv"><span class="k">Цена за грамм</span><span class="v">${money1(gpr(m))}</span></div>
      <div class="kv"><span class="k">Текущий остаток</span><span class="v">${fmtG(m.остаток_г)} г${m.объём_мл?` · ≈${Math.round(m.остаток_г/m.нетто_г*10)/10} уп.`:''}</span></div>
      <div class="kv"><span class="k">Мин. остаток</span><span class="v">${m.мин_остаток_г} г</span></div>
      <div class="kv"><span class="k">Статус</span><span class="v" style="color:${st.badge==='r'?'var(--red)':st.badge==='a'?'var(--amber)':'var(--green)'}">${st.txt}</span></div>
      <div class="kv"><span class="k">Стоимость остатка</span><span class="v">${money(m.остаток_г*gpr(m))}</span></div>
    </div>`,
    [
      `<button class="btn soft" onclick="restockMat('${id}')">📥 Приход</button>`,
      `<button class="btn ghost" onclick="editMaterial('${id}')">✏️ Изменить</button>`,
    ]);
}
/* Образец в поле поправки — обычным дефисом: типографский минус в образце люди копируют, а поле
   number его выбрасывало (−61 давало +61). */
const ОБРАЗЕЦ_ПОПРАВКИ='50 или -61';
/* Поправка граммов: «-61», «−61» (U+2212), «– 61», «2,5». '' — 0; не число — null. */
function числоПоправки(v){
  const s=String(v==null?'':v).trim().replace(/[\u2212\u2013\u2014]/g,'-').replace(/\s+/g,'').replace(',','.');
  if(!s) return 0;
  return /^[-+]?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : null;
}
/* «В расход» без суммы — трата на 0 ₽: галочка недоступна, пока суммы нет. */
function rsИзменена(){
  const s=document.getElementById('rs'), x=document.getElementById('rx'); if(!s||!x) return;
  const есть=+s.value>0;
  if(x.disabled===есть){ x.disabled=!есть; x.checked=есть; }
}
function restockMat(id){
  const m = mById(id);
  openSheet('Приход · '+esc(m.название), `
    <div class="fld-row">
      <label class="fld"><span>Сколько упаковок</span>
        <input id="rq" type="number" inputmode="decimal" value="1" step="0.5"
          oninput="const s=document.getElementById('rs'); if(s) s.value=Math.round((+this.value||0)*${m.цена_упаковки}); rsИзменена()"></label>
      <label class="fld"><span>Сумма покупки, ₽</span>
        <input id="rs" type="number" inputmode="numeric" value="${m.цена_упаковки}" oninput="rsИзменена()"></label>
    </div>
    <div class="fld-row" style="align-items:flex-end">
      <label class="fld" style="flex:1"><span>Дата покупки</span>
        <input id="rd" type="date" value="${todayISO()}"></label>
      <label class="chk" style="flex:1;margin-bottom:12px">
        <input id="rx" type="checkbox"${m.цена_упаковки>0?' checked':' disabled'}>
        <span>В расход</span>
      </label>
    </div>
    <div class="divider"></div>
    <label class="fld"><span>…или поправить граммы без денег</span>
      <input id="rg" type="text" inputmode="text" autocomplete="off" placeholder="${ОБРАЗЕЦ_ПОПРАВКИ}"></label>
    <div class="sm muted">Текущий остаток: ${fmtG(m.остаток_г)} г</div>`,
    [`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`,
     `<button class="btn" onclick="doRestockMat('${id}')">Добавить</button>`]);
}
/* Приход упаковками: граммы на склад, цена упаковки — по последней закупке (ценаПослеПрихода,
   expenses.js), трата — только с суммой: без неё в Расходе появлялась покупка на 0 ₽.
   Возвращает трату для logPurchase или null. DOM нет — тест в expenses.test.js. */
function провестиПриход(m, packs, сумма, дата, вРасход, expenses){
  const add=packs*m.нетто_г;
  m.остаток_г=округлиГ(m.остаток_г+add);
  const ценаДо=m.цена_упаковки;
  m.цена_упаковки=ценаПослеПрихода(m, сумма, packs, дата, expenses);
  // цену до/после помним — удаление закупки должно вернуть и её, а не только граммы
  return (вРасход && сумма>0) ? {материал_id:m.id, название:m.название, кол:packs+' уп.', граммы:add, сумма, дата,
    цена_до:ценаДо, цена_после:m.цена_упаковки} : null;
}
function doRestockMat(id){
  const m=mById(id);
  const rg=document.getElementById('rg'), g=числоПоправки(rg.value);
  статусПоля(rg, g==null ? 'не число' : '');
  if(g==null) return;
  if(g!==0){ // корректировка граммами, без денег. Минус — чтобы убрать лишнее (ошиблись в приходе)
    const было=m.остаток_г;
    m.остаток_г = Math.max(0, округлиГ(m.остаток_г+g));
    save(); closeSheet(); go('stock');
    return toast('Остаток '+fmtG(было)+' → '+fmtG(m.остаток_г)+' г (без денег)');
  }
  if(!числаВПорядке([['rq', true], ['rs']])) return;
  const packs=+document.getElementById('rq').value||0;
  if(packs<=0) return статусПоля(document.getElementById('rq'), 'должно быть больше нуля');
  const сумма=+document.getElementById('rs').value||0;
  const дата=document.getElementById('rd').value||todayISO();
  const з=провестиПриход(m, packs, сумма, дата, document.getElementById('rx').checked, DB.expenses);
  if(з) logPurchase(з);
  save(); closeSheet(); go('stock');
  toast('Приход +'+fmtG(packs*m.нетто_г)+' г'+(з?' · в расход '+money(сумма)+' ('+fmtDay(дата)+')':' · без расхода'));
}
function logPurchase(o){
  if(!DB.expenses) DB.expenses=[];
  // Дата закупки может быть задней (купила в августе, вносит в сентябре) — перелистываем
  // календарь Расхода на её месяц, иначе трата окажется вне выбранного месяца.
  const дата=o.дата||todayISO();
  _expPeriod=periodShowing(дата, _expPeriod);
  // граммы храним, чтобы удаление закупки могло вернуть склад в прежнее состояние
  DB.expenses.push({id:uid('e'), дата, категория:'материалы', граммы:o.граммы||0,
    цена_до:o.цена_до, цена_после:o.цена_после,
    сумма:o.сумма||0, заметка:(o.название||'Закупка')+(o.кол?' · '+o.кол:''), материал_id:o.материал_id||null});
}

/* ==================== ПРИХОД СПИСКОМ ==================== */
/* Варианты для выпадашки материала. Кандидаты подбора — наверх, остальные — как на складе.
   Бренд в подписи: иначе «Оксид 6%» от разных марок не различить. Слово «Краска» в начале
   не пишем: в выпадашке шириной в телефон из-за него обрезался бренд, а почти весь склад — краска. */
const подписьВыбора=m=>withBrand(m.название.replace(/^краска\s+/i,''), m.бренд);
function matOptions(id, candIds){
  let h='';
  if(candIds&&candIds.length){
    h+=candIds.map(cid=>{const c=mById(cid); return c?`<option value="${c.id}">${esc(подписьВыбора(c))}</option>`:'';}).join('');
    h+=`<option value="" disabled>──────────</option>`;
  }
  h+=sortMats(DB.materials).map(m=>
    `<option value="${m.id}" ${m.id===id?'selected':''}>${esc(подписьВыбора(m))}</option>`).join('');
  return h;
}
/* Поле выбора материала. Текст выбранного — обычной строкой, она переносится; сам список прозрачный
   поверх и открывается касанием, как обычно. Голый <select> переносить не умеет и резал длинные
   названия («Кислотная смывка шаг 1 · Hair Se») об край поля. */
function выборМатериала(id, candIds, onchange){
  const m=id?mById(id):null;
  return `<span class="pick"><span class="pick-t">${m?esc(подписьВыбора(m)):'— выбрать —'}</span>
    <select aria-label="Материал" onchange="${onchange}"><option value="">— выбрать —</option>${matOptions(id, candIds)}</select></span>`;
}
/* Подбор отказался от кандидатов из-за бренда — над выбором видно, из-за чего:
   «в строке «Estel», на складе — Helen Seward»; кандидатов несколько — все их бренды:
   «в строке «Igora», на складе — Estel, Londa, Matrix». Слово берём из строки как написано.
   Общая для прихода списком и мастера работы. */
function подписьЧужогоБренда(r){
  const ms=(r.кандидаты||[]).map(mById).filter(Boolean);
  if(!r.бренд || !ms.length) return 'не распознано — выберите';
  const raw=r.raw||'', i=raw.toLowerCase().indexOf(r.бренд);
  const слово=i>=0 ? raw.substr(i, r.бренд.length) : r.бренд;
  const у=[...new Set(ms.map(m=>(m.бренд && m.бренд!=='—') ? m.бренд : m.название))];
  return `в строке «${esc(слово)}», на складе — ${esc(у.join(', '))}`;
}
/* Образец в пустом поле — одной формой записи, с единицами и рублями: глядя на три разные формы,
   непонятно, как писать. Тест (parser.test.js) разбирает именно его — образец всегда проходит разбор. */
const ОБРАЗЕЦ_ПРИХОДА='Lumia 6.2 · 2 уп · 1240 ₽\nОксид 6% · 1 уп · 450 ₽\nПудра · 2 уп · 1800 ₽';
/* Образец «Завести склад списком» — обе формы записи: шапка с номерами под ней и строка на оттенок.
   Тест (stock-list.test.js) разбирает именно его на пустом складе — образец всегда создаётся целиком. */
const ОБРАЗЕЦ_СКЛАДА='Helen Seward Lumia 100 мл 892\n6.2, 6.1 40, 7.34, 8.3 15\nHelen Seward Оксид 1000 мл 650\n1.5%, 3%, 6%\nLumia 5.1\nLumia 5.21 30';
/* Черновик живёт между открытиями: можно закрыть, завести недостающий материал и вернуться. */
let _inc=null;
function incomingSheet(){
  if(!DB.materials.length) return toast('Нет материалов — приход не провести');
  if(!_inc) _inc={text:'', rows:[], дата:todayISO(), вРасход:true};
  if(!_inc.дата) _inc.дата=todayISO();
  drawIncoming();
}
function incParse(){
  const el=document.getElementById('inc_text');
  if(el) _inc.text=el.value;
  const t=(_inc.text||'').trim();
  if(!t) return toast('Вставьте список');
  const rows=parseIncomingText(t, DB.materials);
  if(!rows.length) return toast('Не удалось разобрать список');
  _inc.rows=rows; drawIncoming();
  const bad=rows.filter(r=>!r.материал_id).length;
  toast(bad ? `Разобрано, уточните ${bad} ${plural(bad,'позицию','позиции','позиций')}`
            : 'Список разобран ✓');
}
function incClear(){ _inc={text:'', rows:[], дата:todayISO(), вРасход:true}; drawIncoming(); }
function incDel(i){ _inc.rows.splice(i,1); drawIncoming(); }
/* Правка строки. Смена материала или количества пересчитывает граммы и сумму —
   но только те, которых не трогали руками: введённое вручную важнее подстановки. */
function incSet(i, поле, v){
  const r=_inc.rows[i]; if(!r) return;
  // минус не проводится: строка не готова, у поля статус. Перерисовываем, только когда статус
  // появился или ушёл — иначе касание соседнего поля терялось бы в перерисовке
  const былМинус=(r.граммы<0)||(r.сумма<0)||(r.уп<0);
  if(поле==='г'){ r.граммы=+v||0; r._gТронут=true; return (былМинус||r.граммы<0) ? наМесте(drawIncoming) : incTotals(); }
  if(поле==='с'){ r.сумма=+v||0; r._sТронут=true; return (былМинус||r.сумма<0) ? наМесте(drawIncoming) : incTotals(); }
  if(поле==='m'){ r.материал_id=v||null; r.кандидаты=null; r.бренд=null; }
  if(поле==='уп'){ r.уп=+v||0; if(r.уп<0) return наМесте(drawIncoming); }
  if(!r._gТронут) r.граммы=null;
  if(!r._sТронут) r.сумма=null;
  incFill(r); наМесте(drawIncoming);
}
/* «Новый материал» из строки, которую не узнали или где бренд чужой: карточка с названием и брендом
   из строки; после сохранения строка привязана к нему, черновик прихода на месте. */
let _новыйДля=null;
function incНовый(i){
  const r=_inc.rows[i]; if(!r) return;
  editMaterial(null, {...новыйИзСтроки(r, DB.materials), приход:i});
}
function incRowHtml(r, i){
  const m=r.материал_id?mById(r.материал_id):null;
  // бренд в строке не тот, что у кандидата, — строка нераспознанная, кандидат первым в списке
  const чуж=!m && !!r.бренд;
  const amb=!m && !чуж && r.кандидаты && r.кандидаты.length;
  const style = amb ? 'border-color:var(--amber-line);background:var(--amber-soft)'
              : !m ? 'border-color:var(--red-line);background:var(--red-soft)' : '';
  const label = чуж ? `<span style="color:var(--red)">${подписьЧужогоБренда(r)}</span>`
              : amb ? '<span style="color:var(--amber)">найдено несколько — выберите</span>'
              : !m ? '<span style="color:var(--red)">не распознано — выберите</span>'
              : esc(TYPE[m.тип]||m.тип);   // тип может прийти из чужой копии — как в карточке
  // цена уп. в подсказке — та, что поставит проведение: приход задним числом её не меняет
  const ценаНов = m && r.сумма>0 && r.уп>0 ? ценаПослеПрихода(m, r.сумма, r.уп, _inc.дата, DB.expenses) : 0;
  const ценаИзм = m && ценаНов && ценаНов!==m.цена_упаковки;
  // Цена за грамм скакнула в разы — почти всегда это другая фасовка (взяла литр вместо 5 л),
  // а не новая цена. Молча переписать цену упаковки = испортить себестоимость всех работ.
  const скачок = ценаИзм && m.цена_упаковки>0 &&
    (ценаНов/m.цена_упаковки>1.5 || ценаНов/m.цена_упаковки<0.67);
  const v=x=>x==null?'':x;
  const минус=x=>x<0 ? '<div class="fld-st">не может быть меньше нуля</div>' : '';
  return `<div class="step-card" style="${style}">
    <div class="row between" style="margin-bottom:7px">
      <span class="xs muted ell grow">«${esc(r.raw)}»</span>
      <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="incDel(${i})">✕</span>
    </div>
    <label class="fld" style="margin-bottom:8px"><span>${label}</span>
      ${выборМатериала(r.материал_id, (amb||чуж)?r.кандидаты:null, `incSet(${i},'m',this.value)`)}</label>
    ${!m && !amb ? `<button class="btn sm soft" style="margin-bottom:8px" onclick="incНовый(${i})">Новый материал</button>` : ''}
    <div class="fld-row" style="gap:8px">
      <label class="fld" style="margin-bottom:0"><span>Упак.</span>
        <input type="number" inputmode="decimal" step="0.5" value="${v(r.уп)}" onchange="incSet(${i},'уп',this.value)">${минус(r.уп)}</label>
      <label class="fld" style="margin-bottom:0"><span>Грамм</span>
        <input type="number" inputmode="numeric" value="${v(r.граммы)}" onchange="incSet(${i},'г',this.value)">${минус(r.граммы)}</label>
      <label class="fld" style="margin-bottom:0"><span>Сумма, ₽</span>
        <input type="number" inputmode="numeric" value="${v(r.сумма)}" onchange="incSet(${i},'с',this.value)">${минус(r.сумма)}</label>
    </div>
    ${m?`<div class="xs muted" style="margin-top:7px">Остаток ${fmtG(m.остаток_г)} → <b>${fmtG(m.остаток_г+(r.граммы||0))}</b> г · 1 уп. = ${fmtG(m.нетто_г)} г · цена уп. ${
      ценаИзм?`${money(m.цена_упаковки)} → <b style="color:var(--amber)">${money(ценаНов)}</b>`:money(m.цена_упаковки)}</div>`:''}
    ${скачок?`<div class="xs" style="margin-top:6px;color:var(--red)">⚠ цена упаковки меняется в ${
      (ценаНов>m.цена_упаковки?ценаНов/m.цена_упаковки:m.цена_упаковки/ценаНов).toFixed(1)} раза. Похоже, фасовка другая: в карточке 1 уп. = ${fmtG(m.нетто_г)} г. С такой ценой себестоимость работ исказится.</div>`:''}
  </div>`;
}
function incSumHtml(){
  const rows=_inc.rows, готовы=rows.filter(incReady);
  const г=готовы.reduce((s,r)=>s+(r.граммы||0),0);
  const с=готовы.reduce((s,r)=>s+(r.сумма||0),0);
  const нет=rows.length-готовы.length;
  return `<div class="kv"><span class="k">Позиций к проведению</span><span class="v">${готовы.length}${
      нет?` <span class="xs" style="color:var(--red)">· ${нет} не готово</span>`:''}</span></div>
    <div class="kv"><span class="k">Придёт на склад</span><span class="v">+${fmtG(г)} г</span></div>
    <div class="kv"><span class="k">Итого сумма</span><span class="v">${money(с)}</span></div>`;
}
function incReady(r){ return !!r.материал_id && !r.бренд && !(r.граммы<0) && !(r.сумма<0) && !(r.уп<0)
  && ((r.граммы||0)>0 || (r.сумма||0)>0); }
function incTotals(){ const el=document.getElementById('inc_sum'); if(el) el.innerHTML=incSumHtml(); }
function drawIncoming(){
  const rows=_inc.rows;
  const готово=rows.filter(incReady).length;
  openSheet('Приход списком', `
    <div class="card" style="background:var(--brand-soft);border-color:var(--brand-line)">
      <div class="xs" style="color:var(--brand);font-weight:700;margin-bottom:6px">СПИСОК ПОКУПОК</div>
      <textarea id="inc_text" rows="4" style="resize:vertical" onchange="_inc.text=this.value"
        placeholder="${esc(ОБРАЗЕЦ_ПРИХОДА).replace(/\n/g,'&#10;')}">${esc(_inc.text||'')}</textarea>
      <div class="row" style="gap:8px;margin-top:8px">
        <button class="btn sm" style="flex:1;width:auto" onclick="incParse()">🔎 Разобрать</button>
        ${rows.length?`<button class="btn sm ghost" style="flex:none" onclick="incClear()">Очистить</button>`:''}
      </div>
    </div>
    ${rows.length?`
      <div class="section-title"><span>Сверка</span><span class="muted mono">${готово} из ${rows.length}</span></div>
      ${rows.map(incRowHtml).join('')}
      <div class="fld-row" style="align-items:flex-end;margin-top:4px">
        <label class="fld" style="flex:1"><span>Дата покупки</span>
          <input type="date" value="${_inc.дата}" onchange="_inc.дата=this.value;наМесте(drawIncoming)"></label>
        <label class="chk" style="flex:1;margin-bottom:12px">
          <input type="checkbox" ${_inc.вРасход?'checked':''} onchange="_inc.вРасход=this.checked">
          <span>В расход</span>
        </label>
      </div>
      <div class="card" id="inc_sum">${incSumHtml()}</div>`
    :''}
  `, rows.length
    ? [`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`,
       `<button class="btn" onclick="doIncoming()">📥 Провести приход</button>`]
    : [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}
function doIncoming(){
  const rows=_inc.rows.filter(incReady);
  if(!rows.length) return toast('Нечего проводить — уточните позиции');
  const дата=_inc.дата||todayISO(), вРасход=!!_inc.вРасход;
  let итогГ=0, итогС=0, ценИзм=0;
  rows.forEach(r=>{
    const m=mById(r.материал_id); if(!m) return;
    const add=r.граммы||0, packs=r.уп||0, сумма=r.сумма||0;
    m.остаток_г=округлиГ(m.остаток_г+add);
    // цена изменилась → запоминаем новую; цену до/после храним для отката закупки
    // цена — по последней закупке: приход задним числом её не перебивает (ценаПослеПрихода, expenses.js)
    const ценаДо=m.цена_упаковки, нов=ценаПослеПрихода(m, сумма, packs, дата, DB.expenses);
    if(нов!==m.цена_упаковки){ m.цена_упаковки=нов; ценИзм++; }
    if(вРасход && сумма>0) logPurchase({материал_id:m.id, название:m.название,
      кол:packs>0?packs+' уп.':fmtG(add)+' г', граммы:add, сумма, дата,
      цена_до:ценаДо, цена_после:m.цена_упаковки});
    _stockOpen[m.тип]=true;
    итогГ+=add; итогС+=сумма;
  });
  // недоделанные строки не теряем — остаются черновиком до следующего раза
  const остались=_inc.rows.filter(r=>!incReady(r));
  _inc = остались.length ? {text:_inc.text, rows:остались, дата, вРасход} : null;
  _stockQuery='';
  save(); closeSheet(); go('stock');
  const хвост=[];
  if(ценИзм) хвост.push(ценИзм+' ц. обновлено');
  if(остались.length) хвост.push(остались.length+' в черновике');
  toast(`Приход: ${rows.length} ${plural(rows.length,'позиция','позиции','позиций')} · +${fmtG(итогГ)} г`
    + (вРасход&&итогС?' · расход '+money(итогС):'')
    + (хвост.length?' · '+хвост.join(' · '):''));
}

/* ==================== ЗАВЕСТИ СКЛАД СПИСКОМ ====================
   Весь склад одним текстом: вставить → сверка → «Создать». Разбор и создание — parser.js.
   Черновик _список живёт между открытиями, как _inc у прихода. */
let _список=null;
function складСпискомSheet(){
  if(!_список) _список={text:'', группы:[], строки:[], бренды:[], n:0};
  drawСписок();
}
function спРазобрать(){
  const el=document.getElementById('sp_text');
  const t=(el?el.value:_список.text||'').trim();
  if(!t) return toast('Вставьте список');
  _список=разборСклада(t, DB.materials);
  if(!_список.строки.length) return drawСписок(), toast('Не удалось разобрать список');
  drawСписок();
  // «не разобрано» (заголовок, пометки) уточнять нечего — считаем только строки, которые ждут правки
  const ст=сверкаСклада(_список, DB.materials), нет=ст.filter(s=>!['готово','есть','повтор','мусор'].includes(s)).length;
  toast(нет ? `Разобрано, уточните ${нет} ${plural(нет,'строку','строки','строк')}` : 'Список разобран ✓');
}
function спОчистить(){ _список=null; складСпискомSheet(); }
const спГр=id=>_список.группы.find(g=>g.id===id);
/* Правка полей серии и строк — в parser.js (правкаГруппы, правкаСтроки). Окно не перерисовывается
   целиком (спОбновить): поле, в которое перешли после правки, остаётся под пальцем. */
function спПоле(id, поле, v){ правкаГруппы(_список, id, поле, v, DB.materials); спОбновить(); }
function спСтрока(i, поле, v){ правкаСтроки(_список, i, поле, v); спОбновить(); }
function спВерно(id){ верноСписка(_список, id); наМесте(drawСписок); }
function спСерия(строка, v){ серияСтрок(_список, строка, v, DB.materials); наМесте(drawСписок); }
function спБренд(строка, v){ брендСтрок(_список, строка, v, DB.materials); наМесте(drawСписок); }
function спУбрать(i){ _список.строки.splice(i,1); наМесте(drawСписок); }
function спУбратьСтроку(строка){ _список.строки=_список.строки.filter(r=>r.строка!==строка || r.группа); наМесте(drawСписок); }
function спУбратьГруппу(id){
  _список.группы=_список.группы.filter(g=>g.id!==id);
  _список.строки=_список.строки.filter(r=>r.группа!==id);
  наМесте(drawСписок);
}
const крас=s=>`<span style="color:var(--red)">${s}</span>`;
/* Поле серии в сверке; «Верно» рядом — подставили похожее: человек оставляет или правит. */
function спПолеСтроки(id, поле, значение, подпись, похоже){
  return `<label class="fld" style="margin:8px 0 0"><span>${подпись}</span>
    <div class="row" style="gap:6px;flex-wrap:nowrap"><input style="flex:1;min-width:0;width:auto" value="${esc(значение)}" onchange="спПоле('${id}','${поле}',this.value)">${
      похоже?`<button class="btn sm soft wauto" style="flex:none" onclick="event.preventDefault();спВерно('${id}')">Верно</button>`:''}</div></label>`;
}
/* Серия в сверке: всё, что уйдёт на склад, — полями с текущими значениями, а не только то, чего
   не было в тексте: «100 мл» вместо «60 мл» и цену правят здесь же, а не после, в каждой карточке.
   Строки — номер (у ухода, пудры, смывки — название) и остаток; пустой остаток — полная упаковка,
   её граммы серым в поле. Мин. остаток — один на серию, пустой — по правилу (минГруппы). */
function спГруппаHtml(g, строки, ст){
  const нетто=неттоГруппы(g), т=esc(TYPE[g.тип]||g.тип), ош=g.ош||{}, краска=g.тип==='краска'||g.тип==='оксид';
  const бренд=спПолеСтроки(g.id, 'бренд', g.бренд==='—'?'':g.бренд,
    g.похоже==='бренд' ? крас('похоже на '+esc(g.бренд)) : g.бренд==='—' && краска ? крас('нет бренда') : 'Бренд',
    g.похоже==='бренд');
  const серия=спПолеСтроки(g.id, 'серия', g.серия,
    g.похоже==='серия' ? крас('похоже на '+esc(g.серия)) : 'Серия', g.похоже==='серия');
  // подставили похожее — у поля кнопка «Верно», в пол-ширины она не помещается: бренд и серия друг под другом
  const брендСерия = g.похоже ? бренд+серия : `<div class="fld-row sp-2" style="gap:8px">${бренд}${серия}</div>`;
  const чис=(поле, знач, доп)=>`<input type="number" inputmode="${поле==='цена'?'numeric':'decimal'}"${доп||''} value="${знач==null?'':знач}" onchange="спПоле('${g.id}','${поле}',this.value)">`;
  const поля=`<div class="fld-row sp-2" style="gap:8px;margin-top:8px">
      <label class="fld" style="margin-bottom:0;min-width:0"><span>${ош.объём?крас(ош.объём):нетто>0?'Объём':крас('нет объёма')}</span>
        <div class="row" style="gap:6px;flex-wrap:nowrap">${чис('объём', g.объём, ' class="sp-v"')}
        <select class="sp-u" aria-label="Единица" onchange="спПоле('${g.id}','ед',this.value)">${['мл','г'].map(u=>`<option ${g.ед===u?'selected':''}>${u}</option>`).join('')}</select></div></label>
      <label class="fld" style="margin-bottom:0;min-width:0"><span>${ош.цена?крас(ош.цена):g.цена>0?'Цена, ₽':крас('нет цены')}</span>
        ${чис('цена', g.цена)}</label>
    </div>
    <div class="fld-row sp-2" style="gap:8px;margin-top:8px">
      <label class="fld" style="margin-bottom:0;min-width:0"><span>${ош.мин?крас(ош.мин):'Мин. остаток, г'}</span>
        ${чис('мин', g.мин, ` placeholder="${минГруппы(g, DB.materials)}"`)}</label>
      <div class="xs muted sp-up">${нетто>0?'1 уп. = '+fmtG(нетто)+' г':''}</div>
    </div>`;
  const имя=!краска;   // у ухода, пудры, смывки строка — название целиком, номера нет
  const строкиHtml=строки.map(({r,i})=>{
    const s=ст[i];
    const статус = s.с==='есть' ? `<span class="muted">уже есть${s.где?' · '+esc(s.где):''}</span>`
      : s.с==='повтор' ? '<span class="muted">повтор</span>'
      : s.с==='остаток' ? крас('остаток меньше нуля')
      : s.с==='номер' ? крас('нет номера') : '';
    return `<div class="sp-r">
        <input class="sp-n" aria-label="${имя?'Название':'Номер'}" value="${esc(имя?названиеСклада(g, r):r.номер)}" onchange="спСтрока(${i},'${имя?'имя':'номер'}',this.value)">
        <input class="sp-o" type="number" inputmode="decimal" aria-label="Остаток, г" value="${r.остаток_г==null?'':r.остаток_г}" placeholder="${нетто>0?Math.round(нетто*10)/10:''}" onchange="спСтрока(${i},'остаток',this.value)">
        <span class="iconbtn sp-x" onclick="спУбрать(${i})" aria-label="Убрать">✕</span>
      </div>${статус?`<div class="sp-st">${статус}</div>`:''}`;
  }).join('');
  return `<div class="step-card">
    <div class="row between" style="gap:8px;align-items:flex-start">
      <div class="grow" style="min-width:0"><b>${esc(g.серия)}</b>
        <div class="xs muted">${g.бренд!=='—'?esc(g.бренд)+' · ':''}${т}</div></div>
      <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="спУбратьГруппу('${g.id}')" aria-label="Убрать серию">✕</span>
    </div>
    ${брендСерия}
    ${поля}
    ${строки.length ? `<div class="sp-cap"><span class="sp-n">${имя?'Название':'Номер'}</span><span class="sp-o">Остаток, г</span><span class="sp-x"></span></div>${строкиHtml}`
      : `<div class="xs" style="color:var(--red);padding:8px 0 4px">нет оттенков</div>`}
  </div>`;
}
/* Строки без серии одной строки текста: «серия «Lumai» не узнана» — поле серии; «Essex есть у Estel
   и Kapous» — поле бренда. */
function спБезСерииHtml(строка, строки){
  const r=строки[0].r, b=r.бренды;
  const кто=b ? (b.length>2 ? b.slice(0,-1).join(', ')+' и '+b[b.length-1] : b.join(' и ')) : '';
  return `<div class="step-card" style="border-color:var(--red-line);background:var(--red-soft)">
    <div class="row between" style="margin-bottom:7px">
      <span class="xs muted ell grow">«${esc(r.raw)}»</span>
      <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="спУбратьСтроку(${строка})" aria-label="Убрать">✕</span>
    </div>
    <label class="fld" style="margin-bottom:6px"><span style="color:var(--red)">${b
      ? `${esc(r.слова)} есть у ${esc(кто)}` : r.слова ? `серия «${esc(r.слова)}» не узнана` : 'серия не узнана'}</span>
      <input ${b?'placeholder="Бренд" ':''}onchange="${b?'спБренд':'спСерия'}(${строка}, this.value)"></label>
    <div class="xs muted">${строки.map(({r})=>esc(r.номер)+(r.остаток_г!=null?' · '+fmtG(r.остаток_г)+' г':'')).join(', ')}</div>
  </div>`;
}
function спМусорHtml(r, i){
  return `<div class="step-card" style="border-color:var(--red-line);background:var(--red-soft)">
    <div class="row between">
      <span class="xs muted ell grow">«${esc(r.raw)}»</span>
      <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="спУбрать(${i})" aria-label="Убрать">✕</span>
    </div>
    <div class="xs" style="color:var(--red);margin-top:4px">не разобрано</div>
  </div>`;
}
/* Счётчик сверки: только ненулевые. «не готово» — как в приходе списком: строке чего-то не хватает
   (бренда, серии, объёма, цены). «не разобрано» — отдельно и не красным: заголовок заметки, пометки
   и описание не материал, делать с ними нечего; в одном красном «8 не готово» терялись две строки,
   которые ждут серию. Повторы — отдельно от «уже есть»: два одинаковых оттенка в своём списке —
   не то же, что материал на складе. */
function спИтог(ст){
  const n=s=>ст.filter(x=>x===s).length;
  const N=n('готово'), M=n('есть'), P=n('повтор'), R=n('мусор'), K=ст.length-N-M-P-R;
  return [N?`${N} ${plural(N,'материал','материала','материалов')}`:'', M?`${M} уже есть`:'',
    P?`${P} ${plural(P,'повтор','повтора','повторов')}`:'', K?`<span style="color:var(--red)">${K} не готово</span>`:'',
    R?`${R} не разобрано`:'']
    .filter(Boolean).join(' · ');
}
/* Сверка — блоки в порядке текста: серия — с первой своей строки, строки без серии и мусор — на своих местах. */
function спСверка(сп){
  const ст=сверкаСкладаПодробно(сп, DB.materials), с=ст.map(x=>x.с);
  const блоки=[];
  сп.группы.forEach(g=>{
    const строки=сп.строки.map((r,i)=>({r,i})).filter(x=>x.r.группа===g.id);
    if(g.изСклада && !строки.length) return;
    блоки.push({с:строки.length?Math.min(g.строка, строки[0].r.строка):g.строка, h:спГруппаHtml(g, строки, ст)});
  });
  const без={};
  сп.строки.forEach((r,i)=>{
    if(r.мусор) блоки.push({с:r.строка, h:спМусорHtml(r,i)});
    else if(!r.группа) (без[r.строка]=без[r.строка]||[]).push({r,i});
  });
  Object.keys(без).forEach(k=>блоки.push({с:+k, h:спБезСерииHtml(+k, без[k])}));
  блоки.sort((a,b)=>a.с-b.с);
  const N=с.filter(s=>s==='готово').length;
  return {N, n:блоки.length, html:`<div class="section-title"><span>Сверка</span><span class="muted mono">${N} из ${ст.length}</span></div>
      ${блоки.map(b=>b.h).join('')}
      <div class="card"><div class="xs muted">Будет создано</div><div style="font-weight:700;margin-top:2px">${спИтог(с)}</div></div>`};
}
function drawСписок(){
  const сп=_список, св=спСверка(сп);
  openSheet('Завести склад списком', `
    <div class="card" style="background:var(--brand-soft);border-color:var(--brand-line)">
      <div class="xs" style="color:var(--brand);font-weight:700;margin-bottom:6px">СПИСОК МАТЕРИАЛОВ</div>
      <textarea id="sp_text" rows="6" style="resize:vertical" onchange="_список.text=this.value"
        placeholder="${esc(ОБРАЗЕЦ_СКЛАДА).replace(/\n/g,'&#10;')}">${esc(сп.text||'')}</textarea>
      <div class="row" style="gap:8px;margin-top:8px">
        <button class="btn sm" style="flex:1;width:auto" onclick="спРазобрать()">🔎 Разобрать</button>
        ${сп.строки.length||сп.группы.length?`<button class="btn sm ghost" style="flex:none" onclick="спОчистить()">Очистить</button>`:''}
      </div>
    </div>
    ${св.n?`<div id="sp_sv">${св.html}</div>`:''}
  `, св.n
    ? [`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`,
       `<button class="btn" id="sp_go" onclick="спСоздать()"${св.N?'':' disabled'}>Создать</button>`]
    : [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}
/* После правки поля: статусы, названия, граммы и итог — на месте, поля не пересоздаются. */
function спОбновить(){
  const box=document.getElementById('sp_sv'), св=спСверка(_список), go=document.getElementById('sp_go');
  if(!box || !go || !св.n) return наМесте(drawСписок);
  обновитьНаМесте(box, св.html);
  go.disabled=!св.N;
}
function спСоздать(){
  const сп=_список;
  const {материалы}=материалыИзСписка(сп, DB.materials);
  if(!материалы.length) return toast('Нечего создавать — уточните строки');
  // черновик — до того, как созданное попадёт на склад: иначе оно же стало бы «уже есть»
  const черн=черновикПослеСоздания(сп, DB.materials);
  DB.materials.push(...материалы);
  материалы.forEach(m=>{ _stockOpen[m.тип]=true; });
  _список=черн;
  const ждут=черн ? черн.строки.length+черн.группы.filter(g=>!черн.строки.some(r=>r.группа===g.id)).length : 0;
  _stockQuery='';
  save(); closeSheet(); go('stock');
  toast(`Создано: ${материалы.length} ${plural(материалы.length,'материал','материала','материалов')}`
    + (ждут ? ` · ${ждут} в черновике` : ''));
}

/* з — заготовка нового из строки прихода списком ({название, бренд, тип, цена, приход}): после
   сохранения строка прихода привязывается к новому материалу (saveMaterialW). */
function editMaterial(id, з){
  const m = id?mById(id):null;
  _новыйДля = !m && з && з.приход!=null ? з.приход : null;
  const н = m || з || {};
  openSheet(m?'Изменить материал':'Новый материал', `
    <label class="fld"><span>Название</span><input id="f_name" value="${esc(н.название||'')}" placeholder="Краска 6.0"></label>
    <label class="fld"><span>Бренд</span><input id="f_brand" value="${esc(н.бренд||'')}" placeholder="Helen Seward"></label>
    <label class="fld"><span>Тип</span><select id="f_type">
      ${Object.keys(TYPE).map(t=>`<option value="${t}" ${н.тип===t?'selected':''}>${TYPE[t]}</option>`).join('')}
    </select></label>
    <div class="fld-row">
      <label class="fld"><span>Объём упаковки, мл</span><input id="f_ml" type="number" inputmode="numeric" value="${m&&m.объём_мл?m.объём_мл:''}" placeholder="100" oninput="autoNet(this)"></label>
      <label class="fld"><span>Цена упаковки, ₽</span><input id="f_price" type="number" inputmode="numeric" value="${m?m.цена_упаковки:з&&з.цена?з.цена:''}" placeholder="620"></label>
    </div>
    <div class="fld-row">
      <label class="fld"><span>Грамм в упаковке</span><input id="f_net" type="number" inputmode="numeric" value="${m?m.нетто_г:''}" placeholder="100"></label>
      <label class="fld"><span>Пустая тара, г</span><input id="f_tare" type="number" inputmode="numeric" value="${m&&m.тара_г?m.тара_г:''}" placeholder="—"></label>
    </div>
    <div class="fld-row">
      <label class="fld"><span>Остаток, г</span><input id="f_rest" type="number" inputmode="numeric" value="${m?m.остаток_г:''}" placeholder="84"></label>
      <label class="fld"><span>Мин. остаток, г</span><input id="f_min" type="number" inputmode="numeric" value="${m?m.мин_остаток_г:30}" placeholder="30"></label>
    </div>`,
    // новый материал — можно сразу весь склад списком; из прихода списком — назад к нему
    [ ...(m?[`<button class="btn danger wauto" onclick="delMaterial('${m.id}')">🗑</button>`]
           :_новыйДля!=null?[`<button class="btn ghost wauto" onclick="_новыйДля=null;drawIncoming()">Назад</button>`]
           :[`<button class="btn ghost wauto" onclick="складСпискомSheet()">Списком</button>`]),
      `<button class="btn" onclick="saveMaterialW('${m?m.id:''}')">Сохранить</button>`]);
}
/* На этикетке пишут мл, работаем в граммах. Плотность НЕ равна 1:
   замер по тюбику краски — 108 г брутто − 15 г тара = 93 г на заявленные 100 мл (0.93).
   Подставляем прикидку по типу; если взвесила — вписывает своё, оно в приоритете. */
const DENSITY={краска:0.93, оксид:1.05, смывка:1, уход:1, пудра:1, химия:1};
function autoNet(el){
  const net=document.getElementById('f_net'); if(!net) return;
  if(net.value && net.dataset.auto!=='1') return;   // введённое вручную не трогаем
  const t=(document.getElementById('f_type')||{}).value||'краска';
  const ml=+el.value||0;
  net.value = ml>0 ? Math.round(ml*(DENSITY[t]||1)) : '';     // минус в объёме — не повод считать минус граммов
  net.dataset.auto='1';
}
function saveMaterialW(id){
  const g=x=>document.getElementById(x).value;
  const name=g('f_name').trim(); if(!name) return toast('Введите название');
  // объём, граммы, тара, цена, остаток, порог — не меньше нуля: «−60 мл» и «−5 г» сохранялись
  if(!числаВПорядке([['f_ml'],['f_price'],['f_net'],['f_tare'],['f_rest'],['f_min']])) return;
  const obj={ бренд:g('f_brand').trim()||'—', название:name, тип:g('f_type'),
    объём_мл:+g('f_ml')||0, тара_г:+g('f_tare')||0,
    нетто_г:+g('f_net')||1, цена_упаковки:+g('f_price')||0,
    остаток_г:+g('f_rest')||0, мин_остаток_г:+g('f_min')||0 };
  const новый={id:uid('m'),...obj};
  if(id){ Object.assign(mById(id), obj); } else DB.materials.push(новый);
  // из строки прихода списком: строка привязана к новому, черновик прихода — на месте
  const r=!id && _новыйДля!=null && _inc ? _inc.rows[_новыйДля] : null;
  _новыйДля=null;
  if(r){
    r.материал_id=новый.id; r.кандидаты=null; r.бренд=null;
    if(!r._gТронут) r.граммы=null;
    if(!r._sТронут) r.сумма=null;
    incFill(r); save(); drawIncoming();
    return toast('Сохранено');
  }
  // Раскрываем группу и сбрасываем поиск — иначе позиция сохранится в свёрнутый раздел
  // и будет выглядеть как непополнившаяся.
  _stockOpen[obj.тип]=true; _stockQuery='';
  save(); closeSheet(); go('stock'); toast('Сохранено');
}
function delMaterial(id){ confirmDo('Удалить материал?', ()=>{
  DB.materials=DB.materials.filter(m=>m.id!==id); save(); closeSheet(); go('stock'); toast('Удалено'); }); }
