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
  if(!(r > 0)) return {cls:'low', badge:'r', txt:'Закончилась'};
  if(r <= min) return {cls:'low', badge:'r', txt:'Мало'};
  if(r <= min*1.5) return {cls:'warn', badge:'a', txt:'Заканчивается'};
  return {cls:'', badge:'g', txt:'В норме'};
}
let _stockQuery='';
function matCardHtml(m){
  const st = stockState(m);
  const pct = Math.max(4, Math.min(100, m.остаток_г/(m.нетто_г)*100));
  return `<div class="card tap gcard" onclick="matSheet('${m.id}')">
    <div class="title ell" style="font-size:13.5px;line-height:1.25">${esc(основаНазвания(m))}</div>
    <div class="xs muted ell" style="margin-top:2px">${esc(m.бренд)}</div>
    <div class="bar ${st.cls}" style="margin-top:8px"><i style="width:${pct}%"></i></div>
    <div class="row between" style="margin-top:6px">
      <span class="mono"><b style="font-size:15px">${fmtG(m.остаток_г)}</b> <span class="xs muted">г</span></span>
      ${st.badge!=='g'?`<span class="badge ${st.badge}" style="padding:2px 7px">${st.txt}</span>`:gpr(m)>0?`<span class="xs muted">${money1(gpr(m))}/г</span>`:`<span class="xs" style="color:var(--amber)">нет цены</span>`}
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
/* Поиск по складу: название, бренд, серия, тип — общим поиском приложения (искатель, parser.js). */
function поСкладу(q){ const подходит=искатель(q); return m=>подходит(m.название, m.бренд, m.серия, TYPE[m.тип]); }
function renderStockBody(){
  const q=_stockQuery.trim().toLowerCase();
  if(q){
    const mm=sortMats(DB.materials.filter(поСкладу(q)));
    if(!mm.length) return `<div class="empty"><div class="em">🔍</div><div class="sm">Ничего не найдено по «${esc(_stockQuery)}»</div></div>`;
    return `<div class="sm muted" style="margin:2px 2px 8px">Найдено: ${mm.length}</div><div class="mgrid">${mm.map(matCardHtml).join('')}</div>`;
  }
  const low = DB.materials.filter(m=>m.остаток_г<=m.мин_остаток_г).length;
  let h = '';
  // Компактные уведомления в один ряд.
  const alerts=[];
  if(low>0) alerts.push(alertChip('r', ICN_ALERT, `${low} мало`, 'открыть список', "открытьЗаказ()"));
  // Резервное копирование живёт в Настройках — на Складе не мозолит.
  if(alerts.length) h += `<div class="alerts">${alerts.join('')}</div>`;
  if(DB.materials.length) h += `<div class="row" style="justify-content:flex-end;margin:-2px 0 8px"><button class="btn sm ghost wauto" onclick="фасовкаSheet()">Фасовка</button></div>`;
  // недоделанный список не должен теряться: после «Создать» кнопки «Завести списком» на экране уже нет
  if(черновикСписка()) h += `<div class="card tap" onclick="складСпискомSheet()"><div class="row between">
    <div class="grow"><div class="title">Приход: черновик</div><div class="sm muted">${черновикСписка()}</div></div><span class="muted">›</span></div></div>`;
  ГРУППЫ_СКЛАДА.forEach(g=>{
    const items = sortMats(DB.materials.filter(m=>m.тип===g.k));
    if(!items.length) return;
    const lowN = items.filter(m=>m.остаток_г<=m.мин_остаток_г).length;
    const open = !!_stockOpen[g.k];
    h += accHeader(g.k, g.ic, g.title, items.length, lowN, open);
    if(open) h += `<div class="mgrid">` + items.map(matCardHtml).join('') + `</div>`;
  });
  // пустой склад ведёт к делу: «Приход» — один вход и для первого заполнения
  if(!DB.materials.length) h += emptyBox('📦','Склад пуст', учётЖдётСервера()) + `<div class="row" style="justify-content:center">
    <button class="btn wauto" onclick="складСпискомSheet()">Приход</button></div>`;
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
/* Цена грамма на экране — до копеек: в карточке её и правят, «9,6» вместо 9,59 сбивало бы. */
const рубГ=v=>(Math.round(v*100)/100).toLocaleString('ru-RU')+' ₽';
function matSheet(id){
  const m = mById(id);
  const st = stockState(m), ц=gpr(m), естьЦ=isFinite(ц);
  const кв=(k,v)=>`<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`;
  openSheet(esc(основаНазвания(m)), `
    <div class="card">
      ${_безТире(m.бренд)?кв('Бренд', esc(m.бренд)):''}
      ${m.серия?кв('Серия', esc(m.серия)):''}
      ${кв('Тип', esc(TYPE[m.тип]||m.тип))}
      ${кв('Цена за грамм', естьЦ?рубГ(ц):'—')}
      ${кв('Остаток', fmtG(m.остаток_г)+' г')}
      ${кв('Напомнить купить при', fmtG(m.мин_остаток_г)+' г')}
      ${кв('Статус', `<span style="color:${st.badge==='r'?'var(--red)':st.badge==='a'?'var(--amber)':'var(--green)'}">${st.txt}</span>`)}
      ${кв('Стоимость остатка', естьЦ?money(m.остаток_г*ц):'—')}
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
  const s=String(v==null?'':v).trim().replace(/[−–—]/g,'-').replace(/\s+/g,'').replace(',','.');
  if(!s) return 0;
  return /^[-+]?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : null;
}
/* «В расход» без суммы — трата на 0 ₽: галочка недоступна, пока суммы нет. */
function rsИзменена(){
  const s=document.getElementById('rs'), x=document.getElementById('rx'); if(!s||!x) return;
  const есть=+s.value>0;
  if(x.disabled===есть){ x.disabled=!есть; x.checked=есть; }
}
/* Сколько граммов пришло в прошлый раз (последняя по дате закупка этого материала с граммами, в один день —
   позже в журнале): мастер обычно берёт ту же фасовку. Прихода ещё не было — граммы упаковки из карточки. */
function прошлыйПриходГ(m, expenses){
  let г=null, д='';
  (expenses||[]).forEach(x=>{
    if(x.категория!=='материалы' || x.материал_id!==m.id || !(+x.граммы>0)) return;
    if((x.дата||'')>=д){ д=x.дата||''; г=+x.граммы; }
  });
  return г!=null ? округлиГ(г) : (+m.нетто_г>0 ? округлиГ(+m.нетто_г) : null);
}
/* Сумма в приходе — граммы × цена грамма, пересчитывается при правке граммов. */
function rqИзменено(ц){
  const q=document.getElementById('rq'), s=document.getElementById('rs');
  if(q && s && ц>0) s.value=Math.round((+q.value||0)*ц);
  rsИзменена();
}
function restockMat(id){
  const m = mById(id), г=прошлыйПриходГ(m, DB.expenses), ц=gpr(m), естьЦ=isFinite(ц) && ц>0;
  openSheet('Приход · '+esc(основаНазвания(m)), `
    <div class="fld-row">
      <label class="fld"><span>Пришло, г</span>
        <input id="rq" type="number" inputmode="decimal" value="${г==null?'':г}" oninput="rqИзменено(${естьЦ?ц:0})"></label>
      <label class="fld"><span>Сумма, ₽</span>
        <input id="rs" type="number" inputmode="numeric" value="${естьЦ&&г?Math.round(г*ц):''}" oninput="rsИзменена()"></label>
    </div>
    <div class="fld-row" style="align-items:flex-end">
      <label class="fld" style="flex:1"><span>Дата покупки</span>
        <input id="rd" type="date" value="${todayISO()}"></label>
      <label class="chk" style="flex:1;margin-bottom:12px">
        <input id="rx" type="checkbox"${естьЦ&&г?' checked':' disabled'}>
        <span>В расход</span>
      </label>
    </div>
    <div class="divider"></div>
    <label class="fld"><span>…или поправить граммы без денег</span>
      <input id="rg" type="text" inputmode="text" autocomplete="off" placeholder="${ОБРАЗЕЦ_ПОПРАВКИ}"></label>
    <div class="row between" style="gap:10px;align-items:center">
      <span class="sm muted">Текущий остаток: ${fmtG(m.остаток_г)} г</span>
      <button class="btn sm soft wauto" style="flex:none" onclick="поВесамSheet('${id}')">По весам</button>
    </div>`,
    [`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`,
     `<button class="btn" onclick="doRestockMat('${id}')">Добавить</button>`]);
}
/* Приход граммами: граммы на склад, цена грамма — по этой покупке (ценаГПослеПрихода, expenses.js), трата — только
   с суммой: без неё в Расходе появлялась покупка на 0 ₽. Цена до и после — в ₽ за грамм (цена_за:'г'): удаление
   закупки вернёт и её, а не только граммы. Возвращает трату для logPurchase или null. DOM нет — тест в expenses.test.js. */
function провестиПриход(m, граммы, сумма, дата, вРасход, expenses){
  const add=округлиГ(+граммы||0);
  m.остаток_г=округлиГ(m.остаток_г+add);
  const ценаДо = typeof m.цена_г==='number' ? m.цена_г : null;
  const после=ценаГПослеПрихода(m, сумма, add, дата, expenses);
  if(после!==ценаДо) задатьЦенуГ(m, после);
  return (вРасход && сумма>0) ? {материал_id:m.id, название:m.название, кол:fmtG(add)+' г', граммы:add, сумма, дата,
    цена_до:ценаДо, цена_после:typeof m.цена_г==='number' ? m.цена_г : null, цена_за:'г'} : null;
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
  const граммы=+document.getElementById('rq').value||0;
  if(граммы<=0) return статусПоля(document.getElementById('rq'), 'должно быть больше нуля');
  const сумма=+document.getElementById('rs').value||0;
  const дата=document.getElementById('rd').value||todayISO();
  const з=провестиПриход(m, граммы, сумма, дата, document.getElementById('rx').checked, DB.expenses);
  if(з) logPurchase(з);
  save(); closeSheet(); go('stock');
  toast('Приход +'+fmtG(граммы)+' г'+(з?' · в расход '+money(сумма)+' ('+fmtDay(дата)+')':' · без расхода'));
}
/* «По весам»: тюбик на весы — остаток = вес с тарой минус пустая тара. Тара живёт только здесь: в карточке
   её больше нет; вписанная запоминается у материала (тара_г — поле и сборки 35). Без денег. */
function поВесамSheet(id){
  const m=mById(id), было=+m.остаток_г||0;
  openSheet('По весам · '+esc(основаНазвания(m)), `
    <div class="fld-row">
      <label class="fld"><span>Вес с тарой, г</span>
        <input id="vb" type="number" inputmode="decimal" oninput="весИзменён(${было})"></label>
      <label class="fld"><span>Пустая тара, г</span>
        <input id="vt" type="number" inputmode="decimal" value="${m.тара_г>0?m.тара_г:''}" oninput="весИзменён(${было})"></label>
    </div>
    <div class="sm muted" id="vr">Текущий остаток: ${fmtG(было)} г</div>`,
    [`<button class="btn ghost" onclick="restockMat('${id}')">Назад</button>`,
     `<button class="btn" onclick="сохранитьВес('${id}')">Сохранить</button>`]);
}
/* Остаток по весам: брутто − тара, не меньше нуля; null — веса нет или он не число. */
function остатокПоВесу(брутто, тара){
  if(брутто==='' || брутто==null || !isFinite(+брутто) || +брутто<0) return null;
  return Math.max(0, округлиГ(+брутто-(+тара||0)));
}
function весИзменён(было){
  const r=остатокПоВесу(document.getElementById('vb').value, document.getElementById('vt').value), el=document.getElementById('vr');
  if(el) el.textContent = r==null ? 'Текущий остаток: '+fmtG(было)+' г' : 'Остаток: '+fmtG(было)+' → '+fmtG(r)+' г';
}
function сохранитьВес(id){
  const m=mById(id);
  if(!числаВПорядке([['vb'],['vt']])) return;
  const vb=document.getElementById('vb'), vt=document.getElementById('vt');
  const r=остатокПоВесу(vb.value, vt.value);
  if(r==null) return статусПоля(vb, 'введите вес');
  const было=m.остаток_г;
  m.остаток_г=r;
  if(+vt.value>0) m.тара_г=+vt.value;
  save(); closeSheet(); go('stock');
  toast('Остаток '+fmtG(было)+' → '+fmtG(r)+' г (по весам)');
}
function logPurchase(o){
  if(!DB.expenses) DB.expenses=[];
  // Дата закупки может быть задней (купила в августе, вносит в сентябре) — перелистываем
  // календарь Расхода на её месяц, иначе трата окажется вне выбранного месяца.
  const дата=o.дата||todayISO();
  _expPeriod=periodShowing(дата, _expPeriod);
  // граммы храним, чтобы удаление закупки могло вернуть склад в прежнее состояние
  DB.expenses.push({id:uid('e'), дата, категория:'материалы', граммы:o.граммы||0,
    цена_до:o.цена_до, цена_после:o.цена_после, ...(o.цена_за ? {цена_за:o.цена_за} : {}),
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
  if(!r.бренд || !ms.length) return 'не нашлось — выберите';
  const raw=r.raw||'', i=raw.toLowerCase().indexOf(r.бренд);
  const слово=i>=0 ? raw.substr(i, r.бренд.length) : r.бренд;
  const у=[...new Set(ms.map(m=>(m.бренд && m.бренд!=='—') ? m.бренд : m.название))];
  return `в строке «${esc(слово)}», на складе — ${esc(у.join(', '))}`;
}
/* Образец в пустом поле — одной формой записи, с единицами и рублями: глядя на три разные формы,
   непонятно, как писать. Тест (parser.test.js) разбирает именно его — образец всегда проходит разбор. */
const ОБРАЗЕЦ_ПРИХОДА='Lumia 6.2 · 186 г · 1240 ₽\nОксид 6% · 1000 г · 450 ₽\nПудра · 500 г · 1800 ₽';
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
  const былМинус=(r.граммы<0)||(r.сумма<0);
  if(поле==='г'){ r.граммы=Math.max(0, +v||0); r._gТронут=true; return incTotals(); }   // минуса в приходе нет
  if(поле==='с'){ r.сумма=Math.max(0, +v||0); r._sТронут=true; return incTotals(); }
  if(поле==='m'){ r.материал_id=v||null; r.кандидаты=null; r.бренд=null; }
  if(!r._gТронут) r.граммы=null;
  if(!r._sТронут) r.сумма=null;
  incFill(r); наМесте(drawIncoming);
}
/* «Новый материал» из строки, которую не узнали или где бренд чужой: карточка с названием и брендом
   из строки; после сохранения строка привязана к нему, черновик прихода на месте. */
let _новыйДля=null;
/* То же для строки формулы «нет на складе» (works.js, заведиИзФормулы): индекс строки в _nw.lines. */
let _новыйВРаботу=null;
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
              : !m ? '<span style="color:var(--red)">не нашлось — выберите</span>'
              : esc(TYPE[m.тип]||m.тип);   // тип может прийти из чужой копии — как в карточке
  // цена грамма после этой покупки: сумма / граммы. Скакнула в разы — почти всегда ошибка в граммах или сумме
  // (взяла литр, а написала как за 5 л): молча переписать цену = испортить себестоимость всех работ
  const ценаСт = m ? (m.цена_г!=null ? +m.цена_г : (m.нетто_г>0 ? (+m.цена_упаковки||0)/m.нетто_г : 0)) : 0;
  const ценаНов = m && r.сумма>0 && r.граммы>0 ? r.сумма/r.граммы : 0;
  const ценаИзм = m && ценаНов && Math.abs(ценаНов-ценаСт)>=0.005;
  const скачок = ценаИзм && ценаСт>0 && (ценаНов/ценаСт>1.5 || ценаНов/ценаСт<0.67);
  const ценаГр=x=>(Math.round(x*100)/100).toLocaleString('ru-RU')+'\u00a0₽/г';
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
      <label class="fld" style="margin-bottom:0"><span>Пришло, г</span>
        <input type="number" inputmode="decimal" min="0" value="${v(r.граммы)}" onchange="incSet(${i},'г',this.value)"></label>
      <label class="fld" style="margin-bottom:0"><span>Сумма, ₽</span>
        <input type="number" inputmode="numeric" min="0" value="${v(r.сумма)}" onchange="incSet(${i},'с',this.value)"></label>
    </div>
    ${m && !(r.граммы<0) && !(r.сумма<0)?`<div class="xs muted" style="margin-top:7px">Остаток ${fmtG(m.остаток_г)} → <b>${fmtG(m.остаток_г+(r.граммы||0))}</b> г · цена ${
      ценаИзм?`${ценаГр(ценаСт)} → <b style="color:var(--amber)">${ценаГр(ценаНов)}</b>`:ценаГр(ценаСт)}</div>`:''}
    ${скачок?`<div class="xs" style="margin-top:6px;color:var(--red)">⚠ цена грамма меняется в ${
      (ценаНов>ценаСт?ценаНов/ценаСт:ценаСт/ценаНов).toFixed(1).replace('.',',')} раза. Проверьте граммы и сумму.</div>`:''}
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
function incReady(r){ return !!r.материал_id && !r.бренд && !(r.граммы<0) && !(r.сумма<0)
  && ((r.граммы||0)>0 || (r.сумма||0)>0); }
function incTotals(){ const el=document.getElementById('inc_sum'); if(el) el.innerHTML=incSumHtml(); }
function drawIncoming(){
  const rows=_inc.rows;
  const готово=rows.filter(incReady).length;
  openSheet('Приход списком', `
    <div class="card" style="background:var(--brand-soft);border-color:var(--brand-line)">
      <div class="xs" style="color:var(--brand);font-weight:700;margin-bottom:6px">СПИСОК ПОКУПОК</div>
      <textarea id="inc_text" rows="4" style="resize:vertical" onchange="_inc.text=this.value"
        oninput="спПродолжение(this)" onclick="спПродолжение(this)" onkeyup="спПродолжение(this)" onblur="спСкрытьПродолжение(this)"
        placeholder="${esc(ОБРАЗЕЦ_ПРИХОДА).replace(/\n/g,'&#10;')}">${esc(_inc.text||'')}</textarea><div class="sug bchips" onmousedown="event.preventDefault()"></div>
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
       `<button class="btn" onclick="doIncoming()">📥 Провести</button>`]
    : [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}
function doIncoming(){
  const rows=_inc.rows.filter(incReady);
  if(!rows.length) return toast('Нечего проводить — уточните позиции');
  const дата=_inc.дата||todayISO(), вРасход=!!_inc.вРасход;
  let итогГ=0, итогС=0, ценИзм=0;
  rows.forEach(r=>{
    const m=mById(r.материал_id); if(!m) return;
    const add=r.граммы||0, сумма=r.сумма||0;
    // проводится так же, как приход из карточки: граммы и сумма, цена грамма — по этой покупке, задним числом
    // не перебивает (провестиПриход). Упаковки строки — только в заметке траты
    const ценаДо=m.цена_г;
    const з=провестиПриход(m, add, сумма, дата, вРасход, DB.expenses);
    if(m.цена_г!==ценаДо) ценИзм++;
    if(з) logPurchase({...з, кол:fmtG(add)+' г'});
    _stockOpen[m.тип]=true;
    итогГ+=add; итогС+=сумма;
  });
  // недоделанные строки не теряем — остаются черновиком до следующего раза
  const остались=_inc.rows.filter(r=>!incReady(r));
  _inc = остались.length ? {text:_inc.text, rows:остались, дата, вРасход} : null;
  _stockQuery='';
  save(); closeSheet(); go('stock');
  const хвост=[];
  if(ценИзм) хвост.push('цена обновлена: '+ценИзм);
  if(остались.length) хвост.push(остались.length+' в черновике');
  toast(`Приход: ${rows.length} ${plural(rows.length,'позиция','позиции','позиций')} · +${fmtG(итогГ)} г`
    + (вРасход&&итогС?' · расход '+money(итогС):'')
    + (хвост.length?' · '+хвост.join(' · '):''));
}

/* ==================== ФАСОВКА ====================
   Сколько граммов в упаковке — по весам мастера, а не пересчётом мл (общий коэффициент 0.93 был замером одного
   тюбика Helen Seward). Строки собираются со склада сами: краска и окислитель — серия бренда одного объёма
   («Keune Tinta Color · 60 мл»), остальное — каждый материал отдельно (два шампуня бренда — разные вещи).
   Поправка граммов меняет нетто у всех материалов строки; остаток не трогаем, цена грамма — от той же цены
   упаковки (заплатили за тюбик столько же, граммов в нём меньше — грамм дороже). Приход берёт граммы новых
   оттенков серии со склада (parser.js, _новаяГруппа), так что поправленное идёт и в следующие покупки. */
function фасовкиСклада(mats){
  const строки=new Map();
  (mats||[]).forEach(m=>{
    const серийный=m.тип==='краска' || m.тип==='оксид';
    const серия=серийный ? String(m.серия||'').trim() : '';
    const мл=+m.объём_мл>0 ? +m.объём_мл : 0;
    const ключ=серийный ? [m.тип, (m.бренд||'').toLowerCase(), серия.toLowerCase(), мл].join('|') : 'm|'+m.id;
    if(!строки.has(ключ)) строки.set(ключ, {ключ, тип:m.тип, бренд:_безТире(m.бренд), серия, имя:серийный ? '' : m.название, мл, ids:[], нетто:[]});
    const с=строки.get(ключ); с.ids.push(m.id); с.нетто.push(+m.нетто_г||0);
  });
  const типы=Object.keys(TYPE);
  return [...строки.values()].map(с=>{
    const есть=с.нетто.filter(x=>x>0), разные=[...new Set(есть)];
    return {...с, г:разные.length===1 ? разные[0] : null, мин:есть.length ? Math.min(...есть) : 0, макс:есть.length ? Math.max(...есть) : 0};
  }).sort((a,b)=>типы.indexOf(a.тип)-типы.indexOf(b.тип) || (a.бренд+a.серия+a.имя).localeCompare(b.бренд+b.серия+b.имя, 'ru') || a.мл-b.мл);
}
/* Новые граммы упаковки материалу: остаток как был, цена грамма — от прежней цены упаковки. */
function задатьФасовку(m, г){
  const было=+m.нетто_г||0;
  if(!(г>0) || г===было) return false;
  const ц=typeof m.цена_г==='number' ? m.цена_г : null;
  const заУпаковку = ц!=null && было>0 ? ц*было : (+m.цена_упаковки||0);
  m.нетто_г=г;
  задатьЦенуГ(m, заУпаковку>0 ? заУпаковку/г : ц);
  return true;
}
let _фас=null;
function фасовкаSheet(){
  _фас={строки:фасовкиСклада(DB.materials), новые:{}};
  let тип='';
  const ряды=_фас.строки.map((с,i)=>{
    const заг=с.тип!==тип ? `<div class="section-title"><span>${esc(TYPE[с.тип]||с.тип)}</span></div>` : ''; тип=с.тип;
    const имя=с.имя || с.серия || с.бренд || '—';
    // без серии (пигменты, оксиды) по бренду и объёму не понять, что внутри — перечисляем
    const внутри=!с.имя && !с.серия ? с.ids.map(mById).filter(Boolean).map(m=>m.тип==='оксид' ? (процентМатериала(m)!=null ? процентМатериала(m)+'%' : имяМатериала(m)) : (имяМатериала(m)||m.номер||'')).filter(Boolean) : [];
    const под=[с.имя||!с.серия ? '' : с.бренд, с.мл ? с.мл+' мл' : '',
      внутри.length ? (внутри.length>4 ? внутри.slice(0,4).join(', ')+' и ещё '+(внутри.length-4) : внутри.join(', ')) : '',
      с.г==null && с.макс ? `сейчас ${fmtG(с.мин)}–${fmtG(с.макс)} г` : ''].filter(Boolean).join(' · ');
    return `${заг}<div class="sp-r" style="margin-top:10px">
        <div class="grow" style="min-width:0"><b class="ell" style="display:block">${esc(имя)}</b>${под?`<div class="xs muted ell">${esc(под)}</div>`:''}</div>
        <input class="sp-o" type="number" inputmode="decimal" min="0" aria-label="Граммов в упаковке" value="${с.г==null?'':с.г}" placeholder="${с.г==null&&с.макс?'разные':''}" onchange="_фас.новые[${i}]=this.value">
        <span class="xs muted" style="flex:none;width:14px">г</span>
      </div>`;
  }).join('');
  openSheet('Фасовка', ряды,
    [`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`, `<button class="btn" onclick="фасовкаСохранить()">Сохранить</button>`]);
}
function фасовкаСохранить(){
  const правки=Object.entries(_фас.новые).map(([i,v])=>({с:_фас.строки[+i], г:Math.round((+v)*10)/10}))
    .filter(x=>x.с && x.г>0 && x.с.нетто.some(n=>n!==x.г));
  if(Object.values(_фас.новые).some(v=>v!=='' && !(+v>0))) return toast('Граммы — число больше нуля');
  if(!правки.length) return closeSheet();
  const n=правки.reduce((s,x)=>s+x.с.ids.length,0);
  confirmDo(`Обновить граммы в упаковке у ${n} ${plural(n,'материала','материалов','материалов')}? Остаток не меняется, цена грамма пересчитается от цены упаковки.`, ()=>{
    let k=0;
    правки.forEach(x=>x.с.ids.forEach(id=>{ const m=mById(id); if(m && задатьФасовку(m, x.г)) k++; }));
    _фас=null; save(); closeSheet(); go('stock');
    toast(`Фасовка: обновлено ${k}`);
  }, 'Обновить', true);
}

/* ==================== ПРИХОД ====================
   Один вход для всего, что мастер принесла из магазина (и для первого заполнения склада): текст списком → сверка →
   «Записать». Строка, которой нет на складе, — новая карточка; которая есть — приход граммами к ней (трата, цена
   грамма по покупке); шапка одного бренда без серии при номере, который есть на складе, — вопрос кнопками в строке.
   Разбор, статусы и создание — parser.js (разборСклада, сверкаСкладаПодробно, приходСтроки, материалыИзСписка).
   Черновик _список живёт между открытиями: дата покупки и «В расход» — в нём же.
   Старый «Приход списком» (incomingSheet) с экрана убран, код пока на месте: карточка нового материала из строки
   прихода (editMaterial с з.приход) ещё ссылается на _inc. */
let _список=null;
/* Что осталось в черновике «Завести списком» — подпись для карточки на Складе, '' — черновика нет. */
function черновикСписка(){
  if(!_список) _список=спЧерновикСУстройства();   // после перезапуска черновик лежит на устройстве
  const сп=_список; if(!сп) return '';
  const n=(сп.строки||[]).length, g=(сп.группы||[]).filter(x=>!x.изСклада).length;
  if(!n && !g) return '';
  return n ? `${n} ${plural(n,'строка ждёт','строки ждут','строк ждут')}` : `${g} ${plural(g,'серия','серии','серий')} без номеров`;
}
function складСпискомSheet(){
  if(!_список) _список=спЧерновикСУстройства() || {text:'', группы:[], строки:[], бренды:[], n:0};
  if(!_список.дата) _список.дата=todayISO();
  if(_список.вРасход==null) _список.вРасход=true;
  drawСписок();
}
/* Ответ на вопрос «это она?»: id — приход к этому материалу, null — своя новая карточка */
function спОтвет(i, id){
  const r=_список.строки[i]; if(!r) return;
  if(id){ r.приход_к=id; delete r.новая; } else { r.новая=true; delete r.приход_к; }
  спОбновить();
}
/* Продолжение слова прямо в поле списка: набрал «he» — плашка «Helen Seward», при узнанном бренде в строке — его
   серии («лю» → Lumia). Варианты — те же, что у полей карточки (вариантыПодсказки): свой склад, потом справочник,
   кириллица ведёт к латинице. Нажатие заменяет недописанное слово значением как на коробке. Без текущего слова
   в начале строки — бренды склада (с пустого склада ничего: коробок у всех разные). */
function спПродолжение(ta){
  const box=ta && ta.nextElementSibling && ta.nextElementSibling.classList.contains('sug') ? ta.nextElementSibling : null; if(!box) return;
  clearTimeout(box._т);
  const до=ta.value.slice(0, ta.selectionStart), нач=до.lastIndexOf('\n')+1, строка=до.slice(нач);
  const m=строка.match(/(^|[\s,;·+]+)([a-zA-Zа-яА-ЯёЁ][\wа-яА-ЯёЁ'’-]*)$/u);
  const слово=m ? m[2] : '', словаДо=строка.slice(0, m ? m.index+m[1].length : строка.length).trim().split(/[\s+]+/).filter(w=>/^[a-zа-яё]/i.test(w));
  const бренд=словаДо.length ? _найтиБренд(_латиницей(словаДо), _брендыСклада(DB.materials)) : null;
  // после бренда серии показываем сразу, без букв; после серии и чисел — ничего (дальше объём и цена)
  if(!слово && (!бренд || словаДо.length>бренд.k+бренд.n)) { box.innerHTML=''; return; }
  // бренда в строке ещё нет: подходят и бренды, и серии («lum» → Lumia · Helen Seward); серия вставится вместе с брендом
  // у бренда с каталогом ухода — его продукты: «Olaplex» → No.1 Bond Multiplier…
  // Продукт уже назван или пошли граммы — молчим: список закрывал бы кнопку под полем
  const кусок=строка.split('+').pop(), л=_брендКаталога(_каталогСлова(кусок));
  const ждёмПродукт=!!л && !/\d\s*(мл|ml|гр?|g|шт|л)(?![а-яa-z])/i.test(кусок) && !продуктПоНазванию(кусок, '');
  let в=бренд ? [...вариантыПодсказки('серия', слово, бренд.b, DB.materials), ...(ждёмПродукт ? вариантыПодсказки('продукт', слово, л.б.бренд, DB.materials) : [])]
    : [...вариантыПодсказки('бренд', слово, '', DB.materials), ...(слово ? вариантыПодсказки('серия', слово, '', DB.materials) : [])];
  в=в.filter(x=>_нрм(x.знач)!==_нрм(слово)).slice(0,6);
  box._в=в.map(x=>({...x, вставка:(!бренд && x.бренд) ? x.бренд+' '+x.знач : x.знач})); box._поз=[ta.selectionStart-слово.length, ta.selectionStart];
  box.innerHTML=в.map((x,i)=>`<button type="button" onclick="спВставить(this,${i})">${esc(x.знач)}${x.бренд && !бренд ? ` <small>${esc(x.бренд)}</small>` : ''}</button>`).join('');
}
function спСкрытьПродолжение(ta){ const box=ta && ta.nextElementSibling; if(box && box.classList.contains('sug')) box._т=setTimeout(()=>{ box.innerHTML=''; }, 220); }
function спВставить(btn, i){
  const box=btn.parentElement, ta=box.previousElementSibling; if(!ta) return;
  const x=(box._в||[])[i]; if(!x) return;
  const [a,b]=box._поз, вставка=(x.вставка||x.знач)+' ';
  ta.value=ta.value.slice(0,a)+вставка+ta.value.slice(b);
  ta.dispatchEvent(new Event('input')); ta.dispatchEvent(new Event('change'));   // _список.text / _inc.text / _nw.формула
  const поз=a+вставка.length; ta.focus(); ta.setSelectionRange(поз, поз);
  clearTimeout(box._т); box.innerHTML='';
  спПродолжение(ta);   // после бренда сразу серии
}
function спРазобрать(){
  const el=document.getElementById('sp_text');
  const t=(el?el.value:_список.text||'').trim();
  if(!t) return toast('Вставьте список');
  _список=разборСклада(t, DB.materials);
  if(!_список.строки.length) return drawСписок(), toast(_список.группы.length ? 'Под шапкой нет номеров' : 'Не удалось разобрать список');
  drawСписок();
  // «не разобрано» (заголовок, пометки) уточнять нечего — считаем только строки, которые ждут правки
  const ст=сверкаСклада(_список, DB.materials), нет=ст.filter(s=>!['готово','есть','повтор','мусор'].includes(s)).length;
  toast(нет ? `Разобрано, уточните ${нет} ${plural(нет,'строку','строки','строк')}` : 'Список разобран ✓');
}
function спОчистить(){ _список=null; try{ localStorage.removeItem(ЧЕРНОВИК_KEY); }catch(e){} складСпискомSheet(); }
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
/* Фасовка из каталога кнопкой: у «Olaplex No.4» без объёма их пять. */
function спФасовка(id, v, ед){ правкаГруппы(_список, id, 'ед', ед, DB.materials); правкаГруппы(_список, id, 'объём', v, DB.materials); наМесте(drawСписок); }
const крас=s=>`<span style="color:var(--red)">${s}</span>`;
/* Поле серии в сверке; «Верно» рядом — подставили похожее: человек оставляет или правит. */
function спПолеСтроки(id, поле, значение, подпись, похоже, тип){
  // плашки-подсказки под полем — те же, что в карточке (полеПодсказки): свой склад, потом справочник, кириллица →
  // как на коробке. У серии отбор по бренду этой же серии (data-brand). Без них бренд и серию печатали руками
  const сугг=`id="sp_${поле}_${id}" data-sug="${поле}"${поле==='серия'?` data-brand="sp_бренд_${id}" data-type="${тип||'краска'}"`:''} autocomplete="off" spellcheck="false"
      oninput="показатьПодсказки(this)" onfocus="показатьПодсказки(this)" onblur="скрытьПодсказки(this)"`;
  return `<label class="fld" style="margin:8px 0 0"><span>${подпись}</span>
    <div class="row" style="gap:6px;flex-wrap:nowrap"><input style="flex:1;min-width:0;width:auto" ${сугг} value="${esc(значение)}" onchange="спПоле('${id}','${поле}',this.value)">${
      похоже?`<button class="btn sm soft wauto" style="flex:none" onclick="event.preventDefault();спВерно('${id}')">Верно</button>`:''}</div>
    <span class="sug bchips" onmousedown="event.preventDefault()"></span></label>`;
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
  // шапка одного бренда («Estel 60 мл 450»): серии нет — поле пустое, а не бренд второй раз
  const серия=спПолеСтроки(g.id, 'серия', g.толькоБренд ? '' : g.серия,
    g.похоже==='серия' ? крас('похоже на '+esc(g.серия)) : 'Серия', g.похоже==='серия', g.тип);
  // подставили похожее — у поля кнопка «Верно», в пол-ширины она не помещается: бренд и серия друг под другом
  const брендСерия = g.похоже ? бренд+серия : `<div class="fld-row sp-2" style="gap:8px">${бренд}${серия}</div>`;
  const чис=(поле, знач, доп)=>`<input type="number" inputmode="${поле==='цена'?'numeric':'decimal'}"${доп||''} value="${знач==null?'':знач}" onchange="спПоле('${g.id}','${поле}',this.value)">`;
  const поля=`<div class="fld-row sp-2" style="gap:8px;margin-top:8px">
      <label class="fld" style="margin-bottom:0;min-width:0"><span>${ош.объём?крас(ош.объём):нетто>0?'Объём':крас('нет объёма')}</span>
        <div class="row" style="gap:6px;flex-wrap:nowrap">${чис('объём', g.объём, ' class="sp-v"')}
        <select class="sp-u" aria-label="Единица" onchange="спПоле('${g.id}','ед',this.value)">${['мл','г'].map(u=>`<option ${g.ед===u?'selected':''}>${u}</option>`).join('')}</select></div></label>
      <label class="fld" style="margin-bottom:0;min-width:0"><span>${ош.цена?крас(ош.цена):g.цена>0?'Цена, ₽':крас('нет цены')}</span>
        ${чис('цена', g.цена)}</label>
    </div>${!(нетто>0) && (g.фасовки||[]).length ? `<div class="bchips" style="margin-top:8px">${g.фасовки.map(([v,u,п])=>
      `<button type="button" onclick="спФасовка('${g.id}',${v},'${u}')">${esc(п)}</button>`).join('')}</div>` : ''}
    <div class="fld-row sp-2" style="gap:8px;margin-top:8px">
      <label class="fld" style="margin-bottom:0;min-width:0"><span>${ош.мин?крас(ош.мин):'Напомнить купить при остатке, г'}</span>
        ${чис('мин', g.мин, ` placeholder="${минГруппы(g, DB.materials)}"`)}</label>
      <div class="xs muted sp-up">${нетто>0?'1 уп. = '+fmtG(нетто)+' г':''}</div>
    </div>`;
  const имя=!краска;   // у ухода, пудры, смывки строка — название целиком, номера нет
  const строкиHtml=строки.map(({r,i})=>{
    const s=ст[i];
    return `<div class="sp-r">
        <input class="sp-n" aria-label="${имя?'Название':'Номер'}" value="${esc(имя?названиеСклада(g, r):r.номер)}" onchange="спСтрока(${i},'${имя?'имя':'номер'}',this.value)">
        <input class="sp-o" type="number" inputmode="decimal" aria-label="Пришло, г" value="${r.остаток_г==null?'':r.остаток_г}" placeholder="${нетто>0?Math.round(нетто*10)/10:''}" onchange="спСтрока(${i},'остаток',this.value)">
        <span class="iconbtn sp-x" onclick="спУбрать(${i})" aria-label="Убрать">✕</span>
      </div>${спСтатусСтроки(g, r, i, s)}`;
  }).join('');
  return `<div class="step-card">
    <div class="row between" style="gap:8px;align-items:flex-start">
      <div class="grow" style="min-width:0"><b>${esc(g.серия)}</b>
        <div class="xs muted">${g.толькоБренд ? 'без серии' : g.бренд!=='—' ? esc(g.бренд) : ''}${g.толькоБренд || g.бренд!=='—' ? ' · ' : ''}${т}</div></div>
      <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="спУбратьГруппу('${g.id}')" aria-label="Убрать серию">✕</span>
    </div>
    ${брендСерия}
    ${поля}
    ${строки.length ? `<div class="sp-cap"><span class="sp-n">${имя?'Название':'Номер'}</span><span class="sp-o">Пришло, г</span><span class="sp-x"></span></div>${строкиHtml}`
      : `<div class="xs" style="color:var(--red);padding:8px 0 4px">нет оттенков</div>`}
  </div>`;
}
/* Что станет со строкой: новый — карточка; есть на складе — приход граммами с остатком и ценой до и после;
   вопрос — кнопки по кандидатам; остальное — чего не хватает. */
function спСтатусСтроки(g, r, i, s){
  const ряд=t=>`<div class="sp-st">${t}</div>`;
  // имя — как будет у карточки: без серии бренд уже в начале («Keune 5.1»), второй раз не дописываем
  if(s.с==='готово'){ const н=названиеСклада(g, r), сБрендом=g.бренд!=='—' && !g.толькоБренд && !н.toLowerCase().includes(g.бренд.toLowerCase());
    return ряд(`<span class="muted">новый · ${esc(н)}${сБрендом?' · '+esc(g.бренд):''}</span>`); }
  if(s.с==='есть' && s.id){
    const m=mById(s.id); if(!m) return '';
    const п=приходСтроки(_список, r, m), было=gpr(m), цГ=x=>(Math.round(x*100)/100).toLocaleString('ru-RU');
    const изм=п.ценаГ!=null && isFinite(было) && Math.abs(п.ценаГ-было)>=0.005;
    const скачок=изм && было>0 && (п.ценаГ/было>1.5 || п.ценаГ/было<0.67);
    return ряд(`<span style="color:var(--brand);font-weight:600">есть на складе · приход</span> · ${fmtG(m.остаток_г)} → <b>${fmtG(m.остаток_г+п.граммы)}</b> г${s.где?' · на складе '+esc(s.где):''}`)
      + ряд(`<span class="muted">цена ${п.ценаГ==null ? (isFinite(было)?цГ(было)+' ₽/г':'нет') : изм ? `${isFinite(было)?цГ(было):'—'} → <b style="color:var(--amber)">${цГ(п.ценаГ)}</b> ₽/г` : цГ(п.ценаГ)+' ₽/г'}</span>`)
      + (скачок ? ряд(крас(`цена грамма меняется в ${(п.ценаГ>было?п.ценаГ/было:было/п.ценаГ).toFixed(1).replace('.',',')} раза — проверьте граммы и цену`)) : '');
  }
  if(s.с==='есть' || s.с==='повтор') return ряд('<span class="muted">повтор</span>');
  if(s.с==='вопрос'){
    const к=s.кандидаты.map(mById).filter(Boolean);
    const имяК=m=>m.серия ? esc(m.серия) : esc(m.название);
    const вопрос = к.length===1 ? `на складе есть ${esc(к[0].название)} — это она?`
      : `на складе ${esc(r.номер)} есть в ${к.map(имяК).join(' и ')} — которая?`;
    return `<div class="sp-st" style="color:var(--amber)">${вопрос}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin:6px 0 2px">
        ${к.map(m=>`<button type="button" class="btn sm wauto" onclick="спОтвет(${i},'${m.id}')">${к.length===1?'Да, приход':имяК(m)}</button>`).join('')}
        <button type="button" class="btn sm soft wauto" onclick="спОтвет(${i},null)">Нет, новая</button>
      </div>`;
  }
  if(s.с==='остаток') return ряд(крас('меньше нуля'));
  if(s.с==='номер') return ряд(крас('нет номера'));
  if(s.почему) return ряд(крас('бренд — '+s.почему));
  return '';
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
      <input ${b?'placeholder="Бренд" ':''}data-sug="${b?'бренд':'серия'}" autocomplete="off" spellcheck="false"
        oninput="показатьПодсказки(this)" onfocus="показатьПодсказки(this)" onblur="скрытьПодсказки(this)"
        onchange="${b?'спБренд':'спСерия'}(${строка}, this.value)">
      <span class="sug bchips" onmousedown="event.preventDefault()"></span></label>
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
function спИтог(ст, сумма){
  const n=s=>ст.filter(x=>x===s).length;
  const N=n('готово'), M=n('есть'), P=n('повтор'), R=n('мусор'), V=n('вопрос'), K=ст.length-N-M-P-R-V;
  return [N?`${N} ${plural(N,'новый','новых','новых')}`:'', M?`${M} ${plural(M,'приход','прихода','приходов')}`:'',
    P?`${P} ${plural(P,'повтор','повтора','повторов')}`:'', V?`<span style="color:var(--amber)">${V} ${plural(V,'вопрос','вопроса','вопросов')}</span>`:'',
    K?`<span style="color:var(--red)">${K} ${plural(K,'не готова','не готовы','не готовы')}</span>`:'', R?`${R} не разобрано`:'', сумма>0?`${money(сумма)} в расход`:'']
    .filter(Boolean).join(' · ');
}
/* Сверка — блоки в порядке текста: серия — с первой своей строки, строки без серии и мусор — на своих местах. */
function спСверка(сп){
  const ст=сверкаСкладаПодробно(сп, DB.materials);
  // «есть» без материала — тот же оттенок выше в списке другой фасовкой: для записи это повтор
  const с=ст.map(x=>x.с==='есть' && !x.id ? 'повтор' : x.с);
  let сумма=0; сп.строки.forEach((r,i)=>{ if(с[i]==='готово' || с[i]==='есть') сумма+=приходСтроки(сп, r, ст[i].id && mById(ст[i].id)).сумма; });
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
  const N=с.filter(s=>s==='готово'||s==='есть').length, вопросов=с.filter(s=>s==='вопрос').length;
  return {N, вопросов, n:блоки.length, html:`<div class="section-title"><span>Сверка</span><span class="muted mono">${N} из ${ст.length}</span></div>
      ${блоки.map(b=>b.h).join('')}
      <div class="fld-row" style="align-items:flex-end;margin-top:4px">
        <label class="fld" style="flex:1"><span>Дата покупки</span><input type="date" value="${сп.дата||todayISO()}" onchange="_список.дата=this.value"></label>
        <label class="chk" style="flex:1;margin-bottom:12px"><input type="checkbox" ${сп.вРасход===false?'':'checked'} onchange="_список.вРасход=this.checked;спОбновить()"><span>В расход</span></label>
      </div>
      <div class="card"><div class="xs muted">Будет записано</div><div style="font-weight:700;margin-top:2px">${спИтог(с, сп.вРасход===false?0:сумма)}</div></div>`};
}
function drawСписок(){
  const сп=_список, св=спСверка(сп);
  openSheet('Приход', `
    <div class="card" style="background:var(--brand-soft);border-color:var(--brand-line)">
      <div class="xs" style="color:var(--brand);font-weight:700;margin-bottom:6px">СПИСОК ПОКУПОК</div>
      <div class="xs muted" style="margin-bottom:6px">Строка: бренд, серия, объём, цена. Под ней номера через запятую</div>
      <div class="sugwrap"><textarea id="sp_text" rows="6" style="resize:vertical" onchange="_список.text=this.value;спСохранитьЧерновик()"
        oninput="спПродолжение(this)" onclick="спПродолжение(this)" onkeyup="спПродолжение(this)" onblur="спСкрытьПродолжение(this)"
        placeholder="${esc(ОБРАЗЕЦ_СКЛАДА).replace(/\n/g,'&#10;')}">${esc(сп.text||'')}</textarea><div class="sug bchips" onmousedown="event.preventDefault()"></div></div>
      <div class="row" style="gap:8px;margin-top:8px">
        <button class="btn sm" style="flex:1;width:auto" onclick="спРазобрать()">🔎 Разобрать</button>
        ${сп.строки.length||сп.группы.length?`<button class="btn sm ghost" style="flex:none" onclick="спОчистить()">Очистить</button>`:''}
      </div>
    </div>
    ${св.n?`<div id="sp_sv">${св.html}</div>`:''}
  `, св.n
    ? [`<button class="btn ghost" onclick="спЗакрыть()">Отмена</button>`,
       `<button class="btn" id="sp_go" onclick="спЗаписать()"${св.N && !св.вопросов?'':' disabled'}>Записать</button>`]
    : [`<button class="btn ghost" onclick="спЗакрыть()">Закрыть</button>`]);
  спСохранитьЧерновик();
}
/* Закрыть окно: черновик остаётся, плашка «Приход: черновик» на Складе — сразу, а не после перехода по вкладкам */
function спЗакрыть(){ closeSheet(); if(typeof TAB!=='undefined' && TAB==='stock') go('stock'); }
/* Черновик живёт на устройстве: телефон выгружает приложение, и недописанный список терялся. Не в базе —
   база ездит на сервер, черновик одного телефона другим не нужен. */
const ЧЕРНОВИК_KEY='colorist_prihod_draft';
function спСохранитьЧерновик(){
  try{ if(_список && ((_список.text||'').trim() || _список.строки.length)) localStorage.setItem(ЧЕРНОВИК_KEY, JSON.stringify(_список));
       else localStorage.removeItem(ЧЕРНОВИК_KEY); }catch(e){}
}
function спЧерновикСУстройства(){
  try{ const t=localStorage.getItem(ЧЕРНОВИК_KEY); if(!t) return null; const сп=JSON.parse(t);
       return сп && Array.isArray(сп.строки) && Array.isArray(сп.группы) ? сп : null; }catch(e){ return null; }
}
/* После правки поля: статусы, названия, граммы и итог — на месте, поля не пересоздаются. */
function спОбновить(){
  const box=document.getElementById('sp_sv'), св=спСверка(_список), go=document.getElementById('sp_go');
  if(!box || !go || !св.n) return наМесте(drawСписок);
  обновитьНаМесте(box, св.html);
  go.disabled=!св.N || !!св.вопросов;
  спСохранитьЧерновик();
}
/* «Записать»: новые — карточками (остаток = пришедшие граммы), найденные — приходом как из карточки
   (провестиПриход: граммы, цена грамма по покупке, трата). Новая карточка — тоже покупка: трата на её граммы
   по цене строки, если «В расход». Что не готово — остаётся черновиком. */
function спЗаписать(){
  const сп=_список, ст=сверкаСкладаПодробно(сп, DB.materials);
  if(ст.some(s=>s.с==='вопрос')) return toast('Ответьте на вопросы в сверке');
  const дата=сп.дата||todayISO(), вРасход=сп.вРасход!==false;
  const {материалы, готовы}=материалыИзСписка(сп, DB.materials);
  let приходов=0, итогГ=0, итогС=0, ценИзм=0;
  сп.строки.forEach((r,i)=>{
    const s=ст[i]; if(s.с!=='есть' || !s.id) return;
    const m=mById(s.id); if(!m) return;
    const п=приходСтроки(сп, r, m); if(!(п.граммы>0)) return;
    const ценаДо=m.цена_г;
    const з=провестиПриход(m, п.граммы, п.сумма, дата, вРасход, DB.expenses);
    if(m.цена_г!==ценаДо) ценИзм++;
    if(з) logPurchase(з);
    _stockOpen[m.тип]=true; приходов++; итогГ+=п.граммы; итогС+=п.сумма;
  });
  if(!материалы.length && !приходов) return toast('Нечего записывать — уточните строки');
  // черновик — до того, как новое попадёт на склад: иначе оно же стало бы «есть на складе»
  const черн=черновикПослеСоздания(сп, DB.materials);
  материалы.forEach((m,k)=>{
    const п=приходСтроки(сп, сп.строки[готовы[k]]);
    DB.materials.push(m); _stockOpen[m.тип]=true;
    if(вРасход && п.сумма>0) logPurchase({материал_id:m.id, название:m.название, кол:fmtG(п.граммы)+' г', граммы:п.граммы,
      сумма:п.сумма, дата, цена_до:null, цена_после:typeof m.цена_г==='number'?m.цена_г:null, цена_за:'г'});
    итогГ+=п.граммы; итогС+=п.сумма;
  });
  _список=черн; спСохранитьЧерновик();
  const ждут=черн ? черн.строки.length : 0;
  _stockQuery='';
  save(); closeSheet(); go('stock');
  const части=[];
  if(материалы.length) части.push(`${материалы.length} ${plural(материалы.length,'новый','новых','новых')}`);
  if(приходов) части.push(`${приходов} ${plural(приходов,'приход','прихода','приходов')}`);
  части.push(`+${fmtG(итогГ)} г`);
  if(вРасход && итогС) части.push('расход '+money(итогС));
  if(ценИзм) части.push('цена обновлена: '+ценИзм);
  if(ждут) части.push(`${ждут} ${plural(ждут,'строка','строки','строк')} в черновике`); else if(черн) части.push('серия без номеров в черновике');
  toast('Записано: '+части.join(' · '));
}

/* ==================== КАРТОЧКА МАТЕРИАЛА ====================
   По макету 13.12 (ветка «макеты», proto/kartochka.html): тип; бренд и серия; номер (у окислителя — процент, у пудры,
   смывки, ухода, химии — название); собранное название плашкой — меняется при вводе; остаток и цена за грамм;
   минимум. Объёма, граммов в упаковке и тары в карточке больше нет: мастер покупает граммы, а не тюбики
   (тара — в окне «По весам»). Бренд и серия — с вариантами плашками под полем (вариантыПодсказки).
   з — заготовка нового из строки прихода списком ({название, бренд, тип, серия, номер, процент, цена_г, приход}):
   после сохранения строка прихода привязывается к новому материалу (saveMaterialW). */
let _карт=null;   // открытая карточка: цена как была (не перезаписать её округлённой, если не трогали), введённое
const _типКода=т=>т==='краска' ? 'номер' : т==='оксид' ? 'процент' : 'имя';
const ОБРАЗЕЦ_СЕРИИ={краска:'Lumia', оксид:'Oxigent'};   // у пудры, ухода, химии серии обычно нет — поле пустое
const ОБРАЗЕЦ_ИМЕНИ={пудра:'Пудра осветляющая', смывка:'Кислотная смывка шаг 1', уход:'Шампунь Repair', химия:'Кератин', краска:'Пигмент синий'};
function editMaterial(id, з){
  const m = id?mById(id):null;
  _новыйДля = !m && з && з.приход!=null ? з.приход : null;
  _новыйВРаботу = !m && з && з.работа!=null ? з.работа : null;
  const н = m || з || {};
  const тип = TYPE[н.тип] ? н.тип : 'краска';
  const ц = m ? gpr(m) : (з && з.цена_г!=null ? з.цена_г : null);
  const цТекст = ц!=null && isFinite(ц) ? String(Math.round(ц*100)/100) : '';
  // у материала без полей номер и процент — из названия, как их понимает разбор
  const номер = н.номер!==undefined ? н.номер : (н.название ? (номерМатериала(н)||'') : '');
  const процент = н.процент!==undefined ? н.процент : (н.название ? процентМатериала(н) : null);
  const имя = (тип==='краска' && номер) || тип==='оксид' ? '' : (н.номер!==undefined ? имяМатериала(н) : (н.название||''));
  _карт={цена:ц, цТекст, имя, номер, процент:процент==null?'':String(процент)};
  openSheet(m?'Изменить материал':'Новый материал', `
    <label class="fld"><span>Тип</span><select id="f_type" onchange="картТип()">
      ${Object.keys(TYPE).map(t=>`<option value="${t}" ${тип===t?'selected':''}>${TYPE[t]}</option>`).join('')}
    </select></label>
    <div class="fld-row sug-row">
      ${полеПодсказки('f_brand', 'бренд', _безТире(н.бренд), 'Helen Seward', 'картНазвание()')}
      ${полеПодсказки('f_series', 'серия', н.серия||'', ОБРАЗЕЦ_СЕРИИ[тип]||'', 'картНазвание()', 'f_brand', undefined, 'f_type')}
    </div>
    <div id="f_code">${картКод(тип)}</div>
    <div class="mname" id="f_nameBox"></div>
    <div class="fld-row">
      <label class="fld"><span>Остаток, г</span><input id="f_rest" type="number" inputmode="decimal" value="${m?m.остаток_г:''}"></label>
      <label class="fld"><span>Цена, ₽ за г</span><input id="f_price" type="number" inputmode="decimal" step="0.01" value="${цТекст}" placeholder="8,9"></label>
    </div>

    <div class="fld-row">
      <label class="fld"><span>Напомнить купить при остатке, г</span><input id="f_min" type="number" inputmode="numeric" value="${m?m.мин_остаток_г:30}" placeholder="30"></label>
      <div></div>
    </div>`,
    // новый материал — можно сразу весь склад списком; из прихода списком — назад к нему
    [ ...(m?[`<button class="btn danger wauto" onclick="delMaterial('${m.id}')">🗑</button>`]
           :_новыйДля!=null?[`<button class="btn ghost wauto" onclick="_новыйДля=null;drawIncoming()">Назад</button>`]
           :_новыйВРаботу!=null?[`<button class="btn ghost wauto" onclick="_новыйВРаботу=null;drawNewWork()">Назад</button>`]
           :[`<button class="btn ghost wauto" onclick="складСпискомSheet()">Списком</button>`]),
      `<button class="btn" onclick="saveMaterialW('${m?m.id:''}')">Сохранить</button>`]);
  картНазвание();
}
/* Поле номера по типу: краска — номер и, пока номера нет, название (прямой пигмент); окислитель — процент;
   остальное — название на всю ширину. Значения — из уже введённого: смена типа их не стирает. */
function картКод(тип){
  const к=_карт||{}, кк=_типКода(тип);
  if(кк==='имя') return `<label class="fld"><span>Название</span><input id="f_name" value="${esc(к.имя||'')}" placeholder="${ОБРАЗЕЦ_ИМЕНИ[тип]||''}" autocomplete="off" spellcheck="false" data-sug="продукт" data-brand="f_brand" data-type="f_type"
      oninput="показатьПодсказки(this);картНазвание()" onfocus="показатьПодсказки(this)" onblur="скрытьПодсказки(this)"><span class="sug bchips" onmousedown="event.preventDefault()"></span></label>`;
  if(кк==='процент') return `<div class="fld-row">
      <label class="fld"><span>Процент</span><input id="f_pct" inputmode="decimal" autocomplete="off" value="${esc(к.процент||'')}" placeholder="6" oninput="картНазвание()"></label><div></div></div>`;
  return `<div class="fld-row">
      <label class="fld"><span>Номер</span><input id="f_num" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(к.номер||'')}" placeholder="6.2" oninput="картНазвание()"></label>
      <label class="fld" id="f_nameWrap"><span>Или название</span><input id="f_name" value="${esc(к.имя||'')}" placeholder="Пигмент синий" oninput="картНазвание()"></label></div>`;
}
function картТип(){
  картЗапомнить();
  const т=document.getElementById('f_type').value, b=document.getElementById('f_code'), с=document.getElementById('f_series');
  if(b) b.innerHTML=картКод(т);
  if(с){ с.placeholder=ОБРАЗЕЦ_СЕРИИ[т]||''; const box=с.closest('label')&&с.closest('label').querySelector('.sug'); if(box) box.innerHTML=''; if(document.activeElement===с) показатьПодсказки(с); }   // плашки прежнего типа не висят
  картНазвание();
}
function картЗапомнить(){
  const v=id=>{ const el=document.getElementById(id); return el ? el.value : null; };
  if(!_карт) _карт={};
  if(v('f_num')!=null) _карт.номер=v('f_num');
  if(v('f_pct')!=null) _карт.процент=v('f_pct');
  if(v('f_name')!=null) _карт.имя=v('f_name');
}
/* Номер как в базе: канон («7/1», «7-1», «07n» → 7.1, 7N), иначе — как вписан (точкой вместо , / -). */
const номерИзПоля=v=>{ const s=String(v==null?'':v).trim(); return канонНомер(s) || s.replace(/(\d)[,\/-](\d)/g,'$1.$2'); };
/* Черновик материала по полям карточки — для плашки и сохранения: {м, имя}. */
function картЧерновик(){
  const v=id=>{ const el=document.getElementById(id); return el ? el.value : null; };
  const тип=v('f_type') || 'краска', кк=_типКода(тип), к=_карт||{};
  const м={тип, бренд:String(v('f_brand')||'').trim(), серия:String(v('f_series')||'').trim(), номер:'', процент:null};
  if(кк==='номер') м.номер=номерИзПоля(v('f_num')!=null ? v('f_num') : к.номер);
  if(кк==='процент') м.процент=канонПроцент(v('f_pct')!=null ? v('f_pct') : к.процент, true);
  const имя = кк==='процент' || (кк==='номер' && м.номер) ? '' : String(v('f_name')!=null ? v('f_name') : (к.имя||'')).trim();
  return {м, имя};
}
/* Плашка «Название Lumia 6.2 · Helen Seward»: основа жирно, бренд — серым, как в макете. */
function плашкаНазвания({м, имя}){
  const о=основаНазвания(м, имя), полн=названиеМатериала(м, имя);
  const хвост=о && полн.length>о.length ? полн.slice(о.length).trim() : '';
  return `<span class="lab">Название</span><b>${о?esc(о):'—'}</b>${хвост?`<span class="muted">${esc(хвост)}</span>`:''}`;
}
function картНазвание(){
  const b=document.getElementById('f_nameBox'); if(!b) return;
  const ч=картЧерновик();
  b.innerHTML=плашкаНазвания(ч);
  // у краски с номером название собирается из серии и номера — поле «Название» прячем, место остаётся
  const w=document.getElementById('f_nameWrap'); if(w) w.style.visibility = ч.м.номер ? 'hidden' : '';
}
/* Граммы упаковки нового материала — только для полей сборки 35 (цена упаковки, «уп.» в заказе, полоска остатка).
   Краске — объём тюбика серии или бренда из справочника × плотность; иначе — остаток при заведении; нет и его — 100. */
function неттоНового(м, остаток){
  // своя серия на складе (в том числе поправленная «Фасовкой») — граммы как у неё, справочник потом
  if(м.тип==='краска' || м.тип==='оксид'){
    const б=_нрм(_безТире(м.бренд)), с=_нрм(м.серия||'');
    const свои=DB.materials.filter(x=>x.тип===м.тип && _нрм(_безТире(x.бренд))===б && _нрм(x.серия||'')===с && +x.нетто_г>0);
    if(свои.length) return +свои[свои.length-1].нетто_г;
  }
  const спр=м.тип==='краска' ? брендСправочника(м.бренд) : null;
  const сер=спр && (спр.серии||[]).find(x=>x.серия.toLowerCase()===String(м.серия||'').toLowerCase());
  const мл=(сер && сер.объём) || (спр && спр.объём);
  if(мл>0) return Math.round(мл*(DENSITY[м.тип]||1));
  return остаток>0 ? остаток : 100;
}
/* На этикетке пишут мл, работаем в граммах. Краска — мл = г: коэффициент 0.93 был замером одного тюбика
   Helen Seward и подставлялся всем брендам (у Keune 60 мл выходило 56 г) — убран 15.12. Уже заведённые
   материалы хранят свои граммы (нетто_г) и не меняются; новые той же серии берут граммы со склада (parser.js). */
const DENSITY={краска:1, оксид:1.05, смывка:1, уход:1, пудра:1, химия:1};
function saveMaterialW(id){
  const ч=картЧерновик(), м=ч.м, кк=_типКода(м.тип); let имя=ч.имя;
  // бренд, серия и продукт ухода — как на упаковке, что бы ни вписали; у этого же материала уже стоит кириллица — не держим
  const было=id ? _безТире(mById(id).бренд) : '';
  м.бренд=брендКакНаУпаковке(м.бренд, DB.materials.filter(x=>x.id!==id));
  м.серия=серияКакНаУпаковке(м.серия, м.бренд, DB.materials.filter(x=>x.id!==id), м.тип);
  if(кк==='имя'){ const к=продуктПоНазванию(имя, м.бренд); if(к && типПродукта(к.п)===м.тип){ имя=имяПродукта(к.п); м.бренд=м.бренд||к.бренд; } }
  const полеБ=document.getElementById('f_brand'), неЛат=брендКириллицей(м.бренд) && м.бренд!==было;
  статусПоля(полеБ, неЛат ? БРЕНД_ЛАТИНИЦЕЙ : '');
  if(неЛат){ if(полеБ && полеБ.scrollIntoView) полеБ.scrollIntoView({block:'center'}); return; }
  const полеКода=document.getElementById(кк==='номер' ? 'f_num' : кк==='процент' ? 'f_pct' : 'f_name');
  if(кк==='процент' && String(полеКода.value).trim() && м.процент==null) return статусПоля(полеКода, 'не процент');
  if(!основаНазвания(м, имя)) return статусПоля(полеКода, кк==='номер' ? 'введите номер или название'
    : кк==='процент' ? 'введите процент или серию' : 'введите название');
  статусПоля(полеКода, '');
  // цена, остаток, порог — не меньше нуля: «−5 г» сохранялось
  if(!числаВПорядке([['f_price'],['f_rest'],['f_min']])) return;
  const g=x=>document.getElementById(x).value;
  // без цены не сохраняем (решение 16.12): пустая цена считалась бы нулём в себестоимости каждой работы.
  // Бартер и пробники — тоже с ценой, какую это стоит в магазине, просто без «В расход»
  if(!(+g('f_price')>0)){ const el=document.getElementById('f_price'); статусПоля(el, 'введите цену за грамм'); if(el.scrollIntoView) el.scrollIntoView({block:'center'}); return; }
  const obj={...м, остаток_г:+g('f_rest')||0, мин_остаток_г:+g('f_min')||30};
  obj.название=названиеМатериала(obj, имя);
  const m = id ? mById(id) : {id:uid('m'), объём_мл:0, тара_г:0, нетто_г:неттоНового(м, obj.остаток_г), цена_упаковки:0};
  Object.assign(m, obj);
  delete m._сверить;   // сохранила карточку — значит, поля проверены
  // цену трогаем, только если её правили: 9.59 в поле — это 892/93 до копейки, а не новая цена 9.59
  const pv=g('f_price').trim();
  if(!id || pv!==(_карт&&_карт.цТекст)) задатьЦенуГ(m, pv==='' ? null : +pv);
  if(!id) DB.materials.push(m);
  _карт=null;
  // из строки прихода списком: строка привязана к новому, черновик прихода — на месте
  const r=!id && _новыйДля!=null && _inc ? _inc.rows[_новыйДля] : null;
  _новыйДля=null;
  // из строки формулы «нет на складе»: строка привязана к новому материалу, черновик работы — на месте
  const ln=!id && _новыйВРаботу!=null && _nw ? _nw.lines[_новыйВРаботу] : null;
  _новыйВРаботу=null;
  if(ln){
    ln.материал_id=m.id; ln.кандидаты=null; ln.бренд=null; ln.нет_на_складе=null;
    save(); drawNewWork();
    return toast('Сохранено');
  }
  if(r){
    r.материал_id=m.id; r.кандидаты=null; r.бренд=null;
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

/* ==================== ВАРИАНТЫ БРЕНДА И СЕРИИ ====================
   Плашки под полем, не datalist и не select: datalist на телефоне показывает что хочет, select не даёт вписать своё.
   Варианты — по началу любого слова написаний (brands.js): сначала то, что есть на складе этого мастера, потом
   справочник; для серии при вписанном бренде — только его серии. Кириллица ведёт к латинице как на коробке:
   «эст» → Estel, «мажир» → Majirel и Majirel Cool Cover (серии, начатые с найденной), «кул» → Majirel Cool Cover.
   Нажал — в поле значение как на коробке; не выбрал — остаётся его текст. Не больше пяти. Чистая функция:
   DOM нет, тест в stock-list.test.js. Возвращает [{знач, бренд}] (бренд — у серии: чья она). */
const _нрм=s=>String(s==null?'':s).toLowerCase().replace(/ё/g,'е').replace(/[’`]/g,"'").replace(/\s+/g,' ').trim();
function _сНачалаСлова(ф, t){
  const w=_нрм(ф).split(/[\s-]+/).filter(Boolean);
  for(let k=0;k<w.length;k++) if(w.slice(k).join(' ').startsWith(t)) return true;
  return false;
}
function вариантыПодсказки(поле, текст, бренд, mats, n=5, тип){
  if(поле==='продукт') return _вариантыКаталога(текст, бренд, n, тип);
  // у окислителя и пудры «серия» — именной продукт бренда (Oxigent, Tinta Developer, Blondor), серии красок ни к чему
  if(поле==='серия' && (тип==='оксид' || тип==='пудра')) return _вариантыПродукта(тип, текст, бренд, mats, n);
  // у ухода, смывки и химии серий красок не бывает: только то, что уже заведено своего этого типа
  if(поле==='серия' && тип && тип!=='краска') return _вариантыПродукта(тип, текст, бренд, mats, n);
  const t=_нрм(текст), спр=typeof СПРАВОЧНИК_БРЕНДОВ!=='undefined' ? СПРАВОЧНИК_БРЕНДОВ : [];
  const свои=[], общие=[], частота=new Map();
  const ещё=к=>частота.set(к, (частота.get(к)||0)+1);
  if(поле==='бренд'){
    (mats||[]).forEach(m=>{ const b=_безТире(m && m.бренд); if(b) ещё(b); });
    [...частота].sort((a,b)=>b[1]-a[1]).forEach(([b])=>{
      if(свои.some(x=>_нрм(x.знач)===_нрм(b))) return;
      const з=брендСправочника(b);
      свои.push({знач:b, бренд:'', написания:[b, ...(з ? [з.бренд, ...(з.написания||[])] : [])]});
    });
    спр.forEach(x=>общие.push({знач:x.бренд, бренд:'', написания:[x.бренд, ...(x.написания||[])]}));
  } else {
    const спрБ=брендСправочника(бренд), b=_нрм(_безТире(бренд));
    const тотБренд=x=>!b || _нрм(x)===b || (!!спрБ && _нрм(x)===_нрм(спрБ.бренд));
    (mats||[]).forEach(m=>{ if(m && m.серия && !m._сверить && тотБренд(_безТире(m.бренд)) && (!тип || m.тип===тип)) ещё(m.серия+'\u0000'+_безТире(m.бренд)); });   // серии своего типа: уход в красках ни к чему
    [...частота].sort((a,b)=>b[1]-a[1]).forEach(([к])=>{
      const [с, бр]=к.split('\u0000'), з=брендСправочника(бр);
      const сер=з && (з.серии||[]).find(x=>_нрм(x.серия)===_нрм(с));
      свои.push({знач:с, бренд:бр, написания:[с, ...(сер ? сер.написания||[] : [])]});
    });
    спр.forEach(x=>{ if(b && спрБ!==x) return;
      (x.серии||[]).forEach(с=>общие.push({знач:с.серия, бренд:x.бренд, написания:[с.серия, ...(с.написания||[])]})); });
  }
  const все=[...свои, ...общие];
  let выбор;
  // без букв: свои; у серии при названном бренде и пустом складе — серии этого бренда из справочника
  if(!t) выбор=(поле!=='бренд' && _нрм(_безТире(бренд))) ? [...свои, ...общие] : свои;   // серия: свои, затем серии бренда из справочника
  else {
    let прямо=все.filter(x=>x.написания.some(ф=>_сНачалаСлова(ф, t)));
    // с начала слова ничего («кена»): похожее написание в одну правку, как у разбора («похоже на Keune»)
    if(!прямо.length && t.length>=4) прямо=все.filter(x=>x.написания.some(ф=>{ const ф2=_нрм(ф); return ф2.length>=4 && _правок(t, ф2)===1; }));
    // кириллица → латиница: «мажир» нашло Majirel по «мажирель» — к ней и серии, что с неё начинаются
    const лат=/[а-я]/.test(t) ? прямо.map(x=>_нрм(x.знач)).filter(z=>/^[a-z0-9]/.test(z)) : [];
    выбор=все.filter(x=>прямо.includes(x) || лат.some(z=>_нрм(x.знач).startsWith(z+' ')));
  }
  const было=new Set(), out=[];
  for(const x of выбор){
    const к=_нрм(x.знач)+'|'+(поле==='бренд' ? '' : _нрм(x.бренд));
    if(было.has(к)) continue; было.add(к);
    out.push({знач:x.знач, бренд:x.бренд});
    if(out.length>=n) break;
  }
  return out;
}
/* Готовые продукты из каталога справочника: точно узнанный («4», «бонд перфектор») — первым, дальше всё, что находит общий
   поиск (искатель). Без букв — продукты названного бренда. Возвращает [{знач, бренд, продукт}]. */
function _вариантыКаталога(текст, бренд, n, тип){
  const t=String(текст||'').trim(), свой=_безТире(бренд), спрБ=свой ? брендСправочника(свой) : null;
  if((свой && !(спрБ && спрБ.уход)) || (!t && !спрБ)) return [];
  const точный=t ? продуктПоНазванию(t, бренд) : null, подходит=искатель(t);
  const все=[];
  (спрБ ? [спрБ] : СПРАВОЧНИК_БРЕНДОВ.filter(x=>x.уход)).forEach(б=>б.уход.forEach(п=>{
    if(тип && TYPE[тип] && типПродукта(п)!==тип) return;
    const э=точный && точный.п===п;
    if(э || подходит(имяПродукта(п), б.бренд, (п.н||[]).join(' '), (б.написания||[]).join(' '))) все[э?'unshift':'push']({знач:имяПродукта(п), бренд:б.бренд, продукт:п});
  }));
  return все.slice(0, Math.max(n, 6));
}
function _вариантыПродукта(тип, текст, бренд, mats, n){
  const t=_нрм(текст), b=_нрм(_безТире(бренд)), спр=typeof СПРАВОЧНИК_БРЕНДОВ!=='undefined' ? СПРАВОЧНИК_БРЕНДОВ : [];
  const спрБ=брендСправочника(бренд), тотБренд=x=>!b || _нрм(x)===b || (!!спрБ && _нрм(x)===_нрм(спрБ.бренд));
  const свои=[], общие=[], было=new Set();
  (mats||[]).forEach(m=>{ if(m && m.тип===тип && m.серия && !m._сверить && тотБренд(_безТире(m.бренд)) && !было.has(_нрм(m.серия))){ было.add(_нрм(m.серия)); свои.push({знач:m.серия, бренд:_безТире(m.бренд), написания:[m.серия]}); } });
  спр.forEach(x=>{ if(b && спрБ!==x) return;
    const прод=тип==='оксид' ? (x.окислитель ? [x.окислитель] : []) : тип==='пудра' ? (x.пудра||[]) : [];   // у ухода, смывки, химии справочника нет
    прод.forEach(пр=>{ if(пр && пр.название && !было.has(_нрм(пр.название))){ было.add(_нрм(пр.название)); общие.push({знач:пр.название, бренд:x.бренд, написания:[пр.название, ...(пр.написания||[])]}); } });
  });
  const все=[...свои, ...общие];
  const выбор=!t ? (свои.length ? свои : (b ? общие : [])) : все.filter(x=>x.написания.some(ф=>_сНачалаСлова(ф, t)));
  return выбор.slice(0, n).map(x=>({знач:x.знач, бренд:x.бренд}));
}
/* Поле с плашками: ввод и фокус показывают варианты, нажатие — значение в поле, потом срабатывают input и change.
   брендИз — id поля бренда (у серии): по нему отбор серий, и выбранная серия ставит бренд, если его нет. */
function полеПодсказки(id, поле, значение, образец, наВвод, брендИз, наСмену, типИз){
  return `<label class="fld"><span>${поле==='бренд'?'Бренд':'Серия'}</span>
    <input id="${id}" value="${esc(значение)}"${образец?` placeholder="${esc(образец)}"`:''} autocomplete="off" spellcheck="false"
      data-sug="${поле}"${брендИз?` data-brand="${брендИз}"`:''}${типИз?` data-type="${типИз}"`:''}
      oninput="показатьПодсказки(this);${наВвод||''}" onfocus="показатьПодсказки(this)" onblur="скрытьПодсказки(this)"${наСмену?` onchange="${наСмену}"`:''}>
    <span class="sug bchips" onmousedown="event.preventDefault()"></span></label>`;
}
const _коробкаПодсказок=el=>{ const к=el.closest('label')||el.parentElement; return к && к.querySelector('.sug'); };
function показатьПодсказки(el){
  const box=_коробкаПодсказок(el); if(!box) return;
  clearTimeout(box._т);
  const бр=el.dataset.brand ? ((document.getElementById(el.dataset.brand)||{}).value||'') : '';
  // тип — id селекта типа (карточка) или сам тип (сверки): у окислителя и пудры подсказки другие
  const тп=el.dataset.type ? ((document.getElementById(el.dataset.type)||{}).value || el.dataset.type) : '';
  // нормы расхода: кроме брендов Склада — бренды самих норм; в пустом поле только они, если уже есть
  const изНорм=el.dataset.own==='нормы' ? (DB.нормы||[]).filter(n=>n.бренд).map(n=>({бренд:n.бренд})) : [];
  const откуда=изНорм.length && !el.value.trim() ? изНорм : [...изНорм, ...DB.materials];
  const в=вариантыПодсказки(el.dataset.sug, el.value, бр, откуда, 5, тп).filter(x=>x.знач!==el.value.trim());
  box._в=в;
  box.innerHTML=в.map((x,i)=>`<button type="button" onclick="выбратьПодсказку(this,${i})">${esc(x.знач)}${
    x.бренд && !_безТире(бр) ? ` <small>${esc(x.бренд)}</small>` : ''}</button>`).join('');
}
function скрытьПодсказки(el){
  const box=_коробкаПодсказок(el); if(!box) return;
  // нажатие на плашку на телефоне снимает фокус раньше click — плашки уходят чуть позже
  box._т=setTimeout(()=>{ box.innerHTML=''; }, 220);
}
function выбратьПодсказку(btn, i){
  const box=btn.parentElement, x=(box._в||[])[i], el=(box.closest('label')||box.parentElement).querySelector('input'); if(!x || !el) return;
  el.value=x.знач;
  if(x.бренд && el.dataset.brand){
    const b=document.getElementById(el.dataset.brand);
    if(b && !b.value.trim()){ b.value=x.бренд; b.dispatchEvent(new Event('change')); }
  }
  if(x.продукт && el.dataset.own==='нормы') нрПродукт(x.продукт);
  el.dispatchEvent(new Event('input'));
  clearTimeout(box._т); box.innerHTML='';
  el.dispatchEvent(new Event('change'));
}

/* ==================== СВЕРКА СКЛАДА ====================
   После перехода на поля (материалыВПоля, store.js) — по образцу сверки «Завести списком»: весь склад строками,
   по бренду и серии; то, в чём разбор названия не уверен (_сверить), — сверху, «уточните». Бренд, серию, номер
   правят здесь же. «Готово» снимает вопросы у всех, собирает названия из полей и больше экран не показывает.
   До «Готово» приложение работает, экран открывается при каждом запуске. */
/* Блоки сверки: бренд + серия + тип (в строке у краски номер, у окислителя процент, у прочих — название);
   блоки с вопросами — первыми, дальше как на складе. былиВопросы — id материалов, что были под вопросом при открытии
   окна: поправленный блок остаётся на месте (только гаснет подсветка), а не прыгает вниз, в «Без вопросов».
   g.вопрос — раздел «Уточните», g.уточнить — вопрос ещё не снят. Чистая функция — тест в store.test.js. */
function блокиСверки(mats, былиВопросы){
  const бл=new Map();
  sortMats(mats||[]).forEach(m=>{
    const k=_нрм(_безТире(m.бренд))+'|'+_нрм(m.серия)+'|'+m.тип;
    if(!бл.has(k)) бл.set(k, {бренд:_безТире(m.бренд), серия:m.серия||'', тип:m.тип, ms:[]});
    бл.get(k).ms.push(m);
  });
  const out=[...бл.values()];
  const были=былиВопросы ? new Set(былиВопросы) : null;
  out.forEach(g=>{ g.уточнить=g.ms.some(m=>m._сверить); g.вопрос=были ? g.ms.some(m=>были.has(m.id)) : g.уточнить; });
  return out.filter(g=>g.вопрос).concat(out.filter(g=>!g.вопрос));
}
let _св=[], _свБыли=null;
function сверкаСкладаSheet(){
  _свБыли=(DB.materials||[]).filter(m=>m && m._сверить).map(m=>m.id);
  openSheet('Сверка склада', `<div id="sv_box">${сверкаHtml()}</div>`,
    [`<button class="btn" onclick="сверкаГотово()">Готово</button>`]);
}
function сверкаHtml(){
  _св=блокиСверки(DB.materials, _свБыли);
  const блок=(g, i)=>{
    const кк=_типКода(g.тип);
    const строки=g.ms.map(m=>{
      const ц=gpr(m);
      const поле = кк==='номер' && m.номер ? `<input class="sp-n" aria-label="Номер" autocomplete="off" spellcheck="false" value="${esc(m.номер)}" onchange="свНомер('${m.id}',this.value)">`
        : кк==='процент' ? `<input class="sp-n" aria-label="Процент" inputmode="decimal" autocomplete="off" value="${m.процент==null?'':esc(String(m.процент))}" onchange="свНомер('${m.id}',this.value)">`
        : `<span class="sp-n sv-name">${esc(основаНазвания(m))}</span>`;
      return `<div class="sp-r">${поле}<span class="sv-o">${fmtG(m.остаток_г)} г</span><span class="sv-c">${isFinite(ц)?(Math.round(ц*100)/100).toLocaleString('ru-RU'):'—'}</span></div>`;
    }).join('');
    return `<div class="step-card${g.уточнить?' sv-ask':''}">
      <div class="xs muted">${esc(TYPE[g.тип]||g.тип)}</div>
      <div class="fld-row sp-2 sug-row" style="gap:8px;margin-top:6px">
        ${полеПодсказки('svb'+i, 'бренд', g.бренд, '', '', '', `свПоле(${i},'бренд',this.value)`)}
        ${полеПодсказки('svs'+i, 'серия', g.серия, '', '', 'svb'+i, `свПоле(${i},'серия',this.value)`, g.тип)}
      </div>
      <div class="sp-cap"><span class="sp-n">${кк==='номер'?'Номер':кк==='процент'?'Процент':'Название'}</span><span class="sv-o">Остаток</span><span class="sv-c">₽ за г</span></div>
      ${строки}
    </div>`;
  };
  const вопр=_св.filter(g=>g.вопрос), прочие=_св.filter(g=>!g.вопрос);
  // число у «Уточните» — сколько вопросов осталось; сняли все — раздел «Уточнено»
  const осталось=вопр.reduce((s,g)=>s+g.ms.filter(m=>m._сверить).length,0), всего=прочие.reduce((s,g)=>s+g.ms.length,0);
  const заголовок=(t, n)=>`<div class="section-title"><span>${t}</span><span class="muted mono">${n}</span></div>`;
  return (вопр.length ? заголовок(осталось ? 'Уточните' : 'Уточнено', осталось || '')+вопр.map((g,i)=>блок(g, i)).join('') : '')
    + (прочие.length ? заголовок('Без вопросов', всего)+прочие.map((g,i)=>блок(g, вопр.length+i)).join('') : '');
}
function _свПеререндер(){ const b=document.getElementById('sv_box'); if(b) наМесте(()=>обновитьНаМесте(b, сверкаHtml())); }
/* Правка бренда или серии блока — всем его материалам; вопрос снимается: человек посмотрел и решил. */
function свПоле(i, поле, v){
  const g=_св[i]; if(!g) return;
  let знач=String(v==null?'':v).trim();
  if(поле==='бренд'){ знач=брендКакНаУпаковке(знач, DB.materials.filter(m=>!g.ms.includes(m))); if(брендКириллицей(знач) && знач!==g.бренд){ _свПеререндер(); return toast('Бренд — '+БРЕНД_ЛАТИНИЦЕЙ); } }
  else знач=серияКакНаУпаковке(знач, g.бренд, DB.materials.filter(m=>!g.ms.includes(m)), g.тип);
  if(знач===(поле==='бренд' ? g.бренд : g.серия)) return;
  g.ms.forEach(m=>{ m[поле]=знач; delete m._сверить; m.название=названиеМатериала(m); });
  save(); _свПеререндер();
}
function свНомер(id, v){
  const m=mById(id); if(!m) return;
  if(m.тип==='оксид'){ const p=канонПроцент(v, true); if(p==null && String(v).trim()) return _свПеререндер(); m.процент=p; }
  else m.номер=номерИзПоля(v);
  delete m._сверить; m.название=названиеМатериала(m);
  save(); _свПеререндер();
}
/* «Готово»: вопросы сняты, названия собраны из полей — с этого момента материал называется так, как его
   собирает карточка («Lumia 6.2 · Helen Seward»). */
function сверкаГотово(){
  сверкаЗакрыть(DB.materials);
  DB._сверка_склада=false;
  save(); closeSheet(); go('stock'); toast('Склад сверен');
}
function сверкаЗакрыть(mats){
  (mats||[]).forEach(m=>{ if(!m) return; delete m._сверить; if(m.серия!==undefined) m.название=названиеМатериала(m); });
}
function delMaterial(id){ confirmDo('Удалить материал?', ()=>{
  DB.materials=DB.materials.filter(m=>m.id!==id);
  // слово словаря про удалённый материал больше ничего не значит
  if(Array.isArray(DB.словарь)) DB.словарь=DB.словарь.filter(з=>з.материал_id!==id);
  save(); closeSheet(); go('stock'); toast('Удалено'); }); }
