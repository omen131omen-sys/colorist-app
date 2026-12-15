/* ==================== ЦЕХ «РАСХОД» ====================
   Журнал трат по категориям (закупки материалов приходят сюда со Склада) и оборудование.
   Подробно: docs/workshops/expenses.md */

/* ==================== РАСХОД ==================== */
// «материалы» приходят ТОЛЬКО со склада (Приход) — в ручной ввод не даём, чтобы не путаться.
const EXP_CATS={материалы:'Материалы', расходники:'Расходники', косметика:'Косметика/уход', мелочь:'Мелочь/сервис', еда:'Еда', такси:'Такси', аренда:'Аренда', кредит:'Кредит', налог:'Налог', реклама:'Реклама', обучение:'Обучение', прочее:'Прочее'};
const EXP_MANUAL_CATS=['расходники','косметика','мелочь','еда','такси','аренда','кредит','налог','реклама','обучение','прочее'];
const EXP_CAT_KEYS=Object.keys(EXP_CATS);
let _expPeriod='month';
function setExpPeriod(p){ _expPeriod=p; document.getElementById('view').innerHTML=renderExpenses(); }
function expInPeriod(p){ return (DB.expenses||[]).filter(e=>inPeriod(e.дата,p)); }
function equipTotal(){ return (DB.equipment||[]).reduce((s,e)=>s+(e.цена||0)*(e.кол_во||1),0); }
function renderExpenses(){
  const seg=`<div class="seg" style="margin-bottom:${_expPeriod==='month'?'8px':'12px'}">${W_PERIODS.map(([k,l])=>
    `<button class="${_expPeriod===k?'on':''}" onclick="setExpPeriod('${k}')">${l}</button>`).join('')}</div>`
    + (_expPeriod==='month'?monthNav('renderExpenses'):'');
  const list=expInPeriod(_expPeriod).sort((a,b)=>b.дата.localeCompare(a.дата));
  const total=list.reduce((s,e)=>s+(e.сумма||0),0);
  const byCat={}; list.forEach(e=>byCat[e.категория]=(byCat[e.категория]||0)+(e.сумма||0));
  let h=seg;
  h+=`<div class="stat" style="margin-bottom:6px"><div class="lab">Расход за период</div><div class="num mono">${money(total)}</div></div>`;
  const catChips=EXP_CAT_KEYS.filter(k=>byCat[k]).map(k=>`<span class="chip">${EXP_CATS[k]}: ${money(byCat[k])}</span>`).join('');
  if(catChips) h+=`<div style="margin:2px 0 10px">${catChips}</div>`;
  // Оборудование
  h+=`<div class="card tap" onclick="equipSheet()" style="display:flex;align-items:center;gap:11px">
    <span class="gico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a3.7 3.7 0 0 0-5 5l-6 6 2 2 6-6a3.7 3.7 0 0 0 5-5l-2.2 2.2-2-2Z"/></svg></span>
    <div class="grow"><div class="title">Оборудование</div><div class="sm muted">${(DB.equipment||[]).length} поз. · вложено ${money(equipTotal())}</div></div>
    <span style="color:var(--muted)">›</span></div>`;
  if(!list.length) return h+`<div class="empty"><div class="em">🧾</div><div class="sm">За период трат нет</div></div>`;
  // группировка по дням
  const byDay={}; list.forEach(e=>{ (byDay[e.дата]=byDay[e.дата]||[]).push(e); });
  Object.keys(byDay).sort((a,b)=>b.localeCompare(a)).forEach(day=>{
    const items=byDay[day]; const dTot=items.reduce((s,e)=>s+e.сумма,0);
    h+=`<div class="section-title"><span>${fmtDateFull(day)}</span><span class="muted mono">${money(dTot)}</span></div>`;
    items.forEach(e=>{
      const isAuto=e.категория==='материалы' && e.материал_id;
      h+=`<div class="card${isAuto?'':' tap'}"${isAuto?'':` onclick="editExpense('${e.id}')"`}>
        <div class="row between">
          <div class="grow"><div class="title ell">${esc(e.заметка||EXP_CATS[e.категория]||'Расход')}</div>
            <div class="sm muted">${esc(EXP_CATS[e.категория]||e.категория)}${isAuto?' · со склада':''}</div></div>
          <div class="row" style="gap:10px">
            <div class="title mono">${money(e.сумма)}</div>
            <span class="iconbtn" onclick="event.stopPropagation();delExpense('${e.id}')">🗑</span>
          </div>
        </div>
      </div>`;
    });
  });
  return h;
}
function editExpense(id){
  const e = id ? (DB.expenses.find(x=>x.id===id)||{}) : {категория:'мелочь', сумма:'', дата:todayISO(), заметка:''};
  openSheet(id?'Изменить расход':'Новый расход', `
    <label class="fld"><span>Категория</span>
      <select id="ex_cat">${EXP_MANUAL_CATS.map(k=>`<option value="${k}" ${e.категория===k?'selected':''}>${EXP_CATS[k]}</option>`).join('')}</select></label>
    <div class="fld-row">
      <label class="fld"><span>Сумма, ₽</span><input id="ex_sum" type="number" inputmode="numeric" value="${e.сумма||''}" placeholder="500"></label>
      <label class="fld"><span>Дата</span><input id="ex_date" type="date" value="${e.дата||todayISO()}"></label>
    </div>
    <label class="fld"><span>Заметка</span><input id="ex_note" value="${esc(e.заметка||'')}" placeholder="Чай, такси, вата…"></label>`,
    [ id?`<button class="btn danger wauto" onclick="delExpense('${id}')">🗑</button>`:`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`,
      `<button class="btn" onclick="saveExpense('${id||''}')">Сохранить</button>`]);
}
function saveExpense(id){
  const g=x=>document.getElementById(x).value;
  // минус — статус у поля, без тоста; пустая сумма — как раньше
  if(!числаВПорядке([['ex_sum']])) return;
  const сумма=+g('ex_sum')||0; if(сумма<=0) return toast('Введите сумму');
  const obj={ категория:g('ex_cat'), сумма, дата:g('ex_date')||todayISO(), заметка:g('ex_note').trim()||EXP_CATS[g('ex_cat')] };
  if(id){ const i=DB.expenses.findIndex(x=>x.id===id); if(i>=0) DB.expenses[i]={...DB.expenses[i], ...obj}; }
  else DB.expenses.push({id:uid('e'), ...obj});
  const былП=_expPeriod, былМ=_monthOff;
  _expPeriod=periodShowing(obj.дата, _expPeriod);
  save(); closeSheet(); go('expenses');
  const сменился = _expPeriod!==былП || _monthOff!==былМ;
  toast(сменился ? 'Сохранено · показан '+(_expPeriod==='month'?monthLabel():'весь период') : 'Сохранено');
}
/* Цена упаковки после прихода упаковками — для подсказки в «Приходе списком» (сколько станет цена уп. и не другая
   ли фасовка). Проводится приход граммами (ценаГПослеПрихода). Сумма / упаковки, если отличается на рубль и больше;
   приход задним числом — раньше последней закупки этого материала — цену не трогает. */
function ценаПослеПрихода(m, сумма, packs, дата, expenses){
  if(!(сумма>0 && packs>0) || Math.abs(сумма/packs-m.цена_упаковки)<1) return m.цена_упаковки;
  if(_приходЗаднимЧислом(m, дата, expenses)) return m.цена_упаковки;
  return Math.round(сумма/packs);
}
function _приходЗаднимЧислом(m, дата, expenses){
  const последняя=(expenses||[]).reduce((a,x)=>
    (x.категория==='материалы' && x.материал_id===m.id && (x.дата||'')>a) ? x.дата : a, '');
  return !!последняя && (дата||'')<последняя;
}
/* Цена грамма после прихода: сумма / граммы — последняя покупка, не средняя. Мастер покупает граммы, а не тюбики:
   60 мл вместо 100 дают свою цену грамма, а не цену упаковки, делённую на граммы из карточки. Не меняется, если
   разница на весь приход меньше рубля (округления суммы), и если приход задним числом — раньше последней закупки
   этого материала: свежую цену уже поставила более поздняя закупка (500 10.12 → 600 11.12 → 450 датой 30.11 —
   цена от 600). Такая закупка пишется с цена_до = цена_после, и её удаление цену не возвращает
   (ценуМожноВернуть) и цепочку не чинит (ценаДоСледующей). В тот же день, что последняя, — обновляет. */
function ценаГПослеПрихода(m, сумма, граммы, дата, expenses){
  const было = typeof m.цена_г==='number' ? m.цена_г : null;
  if(!(сумма>0 && граммы>0)) return было;
  const нов=сумма/граммы;
  if(было!=null && Math.abs(нов-было)*граммы<1) return было;
  if(было!=null && _приходЗаднимЧислом(m, дата, expenses)) return было;
  return нов;
}
/* Цены до и после в трате: с задания 26 — ₽ за грамм, отмечены цена_за:'г'; у трат сборки 35 и раньше —
   ₽ за упаковку. Сборка 35 после отката сравнит такую цену с ценой упаковки, не совпадёт — и цену просто не
   вернёт, не испортит. Здесь — значение записи в ₽ за грамм. */
const _заГрамм=x=>x && x.цена_за==='г';
function ценаЗаписиГ(x, v, m){
  if(v==null) return null;
  return _заГрамм(x) ? v : (m && +m.нетто_г>0 ? v / +m.нетто_г : null);
}
/* Вернуть ли цену при удалении закупки. Только если эта закупка — последняя по этому материалу: приход после
   неё уже подтвердил свою цену, и откат на цену «до» затёр бы её (500 → 600 → ещё 600 → удалили первый —
   цена должна остаться 600). «Позже» — по дате, а в один день — по месту в журнале: закупки дописываются в конец
   по порядку. И только если текущая цена — та, что поставила закупка: её могли поправить вручную в карточке.
   Трата в ₽ за грамм сверяется с цена_г, старая — с ценой упаковки (её новая сборка держит = цена_г × нетто). */
function ценуМожноВернуть(e, expenses, m){
  // у записи за грамм цена_до бывает null — до прихода цены не было: тогда возврат — снова «нет цены»
  if(!e || !m || (e.цена_до==null && !_заГрамм(e)) || e.цена_после==null || e.цена_до===e.цена_после) return false;
  if(_заГрамм(e) ? m.цена_г!==e.цена_после : m.цена_упаковки!==e.цена_после) return false;
  const list=expenses||[], i=list.findIndex(x=>x.id===e.id);
  return !list.some((x,j)=> x.id!==e.id && x.категория==='материалы' && x.материал_id===e.материал_id
    && ((x.дата||'')>(e.дата||'') || ((x.дата||'')===(e.дата||'') && j>i)));
}
/* Вернуть цену закупки: цена_до в ₽ за грамм — в цена_г (и упаковку для сборки 35); в ₽ за упаковку — как раньше,
   в цену упаковки, а цена грамма — от неё. */
function вернутьЦенуЗакупки(e, m){
  if(_заГрамм(e)) return задатьЦенуГ(m, e.цена_до);
  m.цена_упаковки=e.цена_до;
  if(m.цена_г!==undefined && +m.нетто_г>0) m.цена_г=e.цена_до / +m.нетто_г;
}
/* Удаляем не последнюю закупку — цену сейчас не возвращаем (её подтвердил приход после), но цепочку
   чиним: следующая закупка того же материала, начатая с цены, которую поставила удалённая, теперь
   начинается с цены до удалённой. Иначе 500 → 600 → 600: удалили первую, потом вторую — вторая
   помнила «до» = 600, и цена так и оставалась 600. Следующая — ближайшая позже (по дате, в один
   день — по месту в журнале). Записи бывают в разных единицах (старая в ₽/уп., новая в ₽/г) — сравниваем
   в ₽ за грамм (m — материал, его нетто), цену до пишем в единицах следующей. Возвращает {id, цена_до} или null. */
function ценаДоСледующей(e, expenses, m){
  if(!e || e.цена_до==null || e.цена_после==null) return null;
  const list=expenses||[], i=list.findIndex(x=>x.id===e.id);
  let след=null, js=-1;
  list.forEach((x,j)=>{
    if(x.id===e.id || x.категория!=='материалы' || x.материал_id!==e.материал_id) return;
    const позже=(x.дата||'')>(e.дата||'') || ((x.дата||'')===(e.дата||'') && j>i);
    const раньшеСлед=!след || (x.дата||'')<(след.дата||'') || ((x.дата||'')===(след.дата||'') && j<js);
    if(позже && раньшеСлед){ след=x; js=j; }
  });
  if(!след) return null;
  if(_заГрамм(след)===_заГрамм(e)) return след.цена_до===e.цена_после ? {id:след.id, цена_до:e.цена_до} : null;
  const а=ценаЗаписиГ(след, след.цена_до, m), б=ценаЗаписиГ(e, e.цена_после, m);
  if(а==null || б==null || Math.abs(а-б)>1e-9*Math.max(1, Math.abs(б))) return null;
  const доГ=ценаЗаписиГ(e, e.цена_до, m);
  return {id:след.id, цена_до:_заГрамм(след) ? доГ : Math.round(доГ * +m.нетто_г)};
}
/* Закупку со склада тоже можно удалить — ошиблись в приходе, надо откатить и деньги, и граммы. */
function delExpense(id){
  const e=(DB.expenses||[]).find(x=>x.id===id); if(!e) return;
  const m=e.материал_id?mById(e.материал_id):null;
  // У старых закупок поля «граммы» нет — достаём число упаковок из заметки («… · 2 уп.»)
  // и умножаем на вес упаковки. Так удаление откатывает склад и для давних записей.
  let г=+e.граммы||0, поЗаметке=false;
  if(!г && m){
    const уп=(e.заметка||'').replace(',','.').match(/(\d+(?:\.\d+)?)\s*уп/i);
    if(уп){ г=Math.round(+уп[1]*m.нетто_г*10)/10; поЗаметке=true; }
  }
  const вернём=(m && г>0) ? Math.min(г, m.остаток_г) : 0;
  const ценаНазад=ценуМожноВернуть(e, DB.expenses, m);
  const цепочка=m ? ценаДоСледующей(e, DB.expenses, m) : null;
  // Закупка меняла цену, но вернуть её нельзя — говорим, что цена останется, чтобы не ждали отката.
  const ценаМенялась = m && e.цена_до!=null && e.цена_после!=null && e.цена_до!==e.цена_после;
  const доГ=ценаНазад ? ценаЗаписиГ(e, e.цена_до, m) : null;
  const оЦене = ценаНазад ? (доГ!=null ? ` Цена вернётся к ${рубГ(доГ)} за грамм.` : '')
    : (ценаМенялась ? ` Цена останется ${рубГ(gpr(m))} за грамм.` : '');
  const msg = (вернём
    ? `Удалить закупку на ${money(e.сумма)}? Со склада уйдёт ${fmtG(вернём)} г${поЗаметке?' (по заметке)':''} — остаток «${m.название}» станет ${fmtG(m.остаток_г-вернём)} г.`
    : (m ? `Удалить закупку на ${money(e.сумма)}? Сколько граммов было в этом приходе — неизвестно, поэтому остаток не изменится.`
         : 'Удалить эту запись расхода?')) + оЦене;
  confirmDo(msg, ()=>{
    if(вернём) m.остаток_г = округлиГ(m.остаток_г-вернём);
    if(ценаНазад) вернутьЦенуЗакупки(e, m);
    if(цепочка){ const след=DB.expenses.find(x=>x.id===цепочка.id); if(след) след.цена_до=цепочка.цена_до; }
    DB.expenses=DB.expenses.filter(x=>x.id!==id);
    save(); closeSheet(); go('expenses');
    toast('Удалено'+(вернём?' · склад −'+fmtG(вернём)+' г':'')+(ценаНазад && доГ!=null?' · цена '+рубГ(доГ)+'/г':''));
  });
}

/* Оборудование / имущество */
function equipSheet(){
  const list=DB.equipment||[];
  const rows=list.map(e=>`<div class="card tap" onclick="editEquip('${e.id}')">
    <div class="row between"><div class="grow"><div class="title ell">${esc(e.название)}</div>
      <div class="sm muted">${e.кол_во||1} шт${e.дата?' · '+fmtDate(e.дата):''}</div></div>
      <div class="title mono">${money((e.цена||0)*(e.кол_во||1))}</div></div></div>`).join('');
  openSheet('Оборудование', `
    <div class="stat" style="margin-bottom:10px"><div class="lab">Всего вложено</div><div class="num mono">${money(equipTotal())}</div></div>
    ${rows||'<div class="sm muted" style="margin-bottom:8px">Пока пусто</div>'}
    <button class="btn soft" onclick="editEquip('')">＋ Добавить оборудование</button>`,
    [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}
function editEquip(id){
  const e = id ? (DB.equipment.find(x=>x.id===id)||{}) : {название:'', кол_во:1, цена:'', дата:todayISO()};
  openSheet(id?'Изменить':'Новое оборудование', `
    <label class="fld"><span>Название</span><input id="eq_name" value="${esc(e.название||'')}" placeholder="Фен Dyson"></label>
    <div class="fld-row">
      <label class="fld"><span>Кол-во</span><input id="eq_qty" type="number" inputmode="numeric" value="${e.кол_во||1}"></label>
      <label class="fld"><span>Цена за шт, ₽</span><input id="eq_price" type="number" inputmode="numeric" value="${e.цена||''}" placeholder="30000"></label>
      <label class="fld"><span>Дата</span><input id="eq_date" type="date" value="${e.дата||todayISO()}"></label>
    </div>`,
    [ id?`<button class="btn danger wauto" onclick="delEquip('${id}')">🗑</button>`:`<button class="btn ghost" onclick="equipSheet()">Назад</button>`,
      `<button class="btn" onclick="saveEquip('${id||''}')">Сохранить</button>`]);
}
function saveEquip(id){
  const g=x=>document.getElementById(x).value;
  const name=g('eq_name').trim(); if(!name) return toast('Введите название');
  if(!числаВПорядке([['eq_qty',true],['eq_price']])) return;
  const obj={ название:name, кол_во:+g('eq_qty')||1, цена:+g('eq_price')||0, дата:g('eq_date')||'' };
  if(id){ const i=DB.equipment.findIndex(x=>x.id===id); if(i>=0) DB.equipment[i]={...DB.equipment[i], ...obj}; }
  else { if(!DB.equipment)DB.equipment=[]; DB.equipment.push({id:uid('q'), ...obj}); }
  save(); equipSheet(); toast('Сохранено');
}
function delEquip(id){ confirmDo('Удалить оборудование из списка?', ()=>{
  DB.equipment=DB.equipment.filter(x=>x.id!==id); save(); equipSheet(); toast('Удалено'); }); }
