/* ==================== ЦЕХ «РАБОТЫ» ====================
   Журнал работ по дням и мастер «Расчёт работы»: формула → строки расхода,
   нормы расхода, цена, маржа; списание и возврат склада. Подробно: docs/workshops/works.md */

/* ==================== РАБОТЫ (журнал по дням) ==================== */
let _wPeriod='month';

function setWPeriod(p){ _wPeriod=p; document.getElementById('view').innerHTML=renderWorks(); }
function renderWorks(){
  const all=[...DB.works].sort((a,b)=>b.дата.localeCompare(a.дата));
  const seg=`<div class="seg" style="margin-bottom:${_wPeriod==='month'?'8px':'12px'}">${W_PERIODS.map(([k,l])=>
    `<button class="${_wPeriod===k?'on':''}" onclick="setWPeriod('${k}')">${l}</button>`).join('')}</div>`
    + (_wPeriod==='month'?monthNav('renderWorks'):'');

  if(!all.length) return seg+emptyBox('📋','Пока нет работ','');

  const works=all.filter(w=>inPeriod(w.дата,_wPeriod));

  // сводка за период. Маржа — только по работам с себестоимостью (margCounted).
  const rev=works.reduce((s,w)=>s+w.цена,0);
  const mw=works.filter(margCounted);
  const mRev=mw.reduce((s,w)=>s+w.цена,0);
  const cost=mw.reduce((s,w)=>s+(w.себестоимость||0),0);
  const marg=mRev-cost;
  let h=seg;
  h+=`<div class="grid-stat" style="margin-bottom:4px">
    <div class="stat"><div class="lab">Выручка</div><div class="num mono">${money(rev)}</div></div>
    <div class="stat"><div class="lab">Маржа</div><div class="num mono" style="color:${mw.length?'var(--green)':'var(--muted)'}">${mw.length?money(marg):'—'}</div></div>
  </div>`;

  if(!works.length) return h+`<div class="empty"><div class="em">🗓️</div><div class="sm">За этот период работ нет</div></div>`;

  // группировка по дням
  const byDay={};
  works.forEach(w=>{ (byDay[w.дата]=byDay[w.дата]||[]).push(w); });
  Object.keys(byDay).sort((a,b)=>b.localeCompare(a)).forEach(day=>{
    const list=byDay[day];
    const dRev=list.reduce((s,w)=>s+w.цена,0);
    h+=`<div class="section-title"><span>${fmtDateFull(day)}</span>
      <span class="muted mono">${list.length} · ${money(dRev)}</span></div>`;
    list.forEach(w=>{
      const svc=sById(w.услуга_id);
      h+=`<div class="card tap" onclick="workSheet('${w.id}')">
        <div class="row between">
          <div class="grow">
            <div class="title ell">${svcInline(svc)} ${esc(w.услуга_назв)}${w.без_склада?' <span class="badge a" style="padding:1px 6px;font-size:10px">задн. числом</span>':''}</div>
            <div class="sm muted ell">${w.формула?esc(w.формула.split('\n')[0]):'без формулы'}</div>
          </div>
          <div class="row" style="gap:10px">
            <div style="text-align:right">
              <div class="title mono">${money(w.цена)}</div>
              ${margCounted(w)?`<div class="xs" style="color:${margLevel(w.маржа,w.цена).c}">${w.маржа<0?'':'+'}${money(w.маржа)}${w.маржа<0?' 🔴':''}</div>`:''}
            </div>
            <span class="iconbtn" onclick="event.stopPropagation();delWork('${w.id}')">🗑</span>
          </div>
        </div>
      </div>`;
    });
  });
  return h;
}
function workSheet(id){
  const w=DB.works.find(x=>x.id===id);
  let steps=w.шаги.map(s=>{
    const m=mById(s.материал_id), ox=s.оксид_id?mById(s.оксид_id):null;
    return `<div class="step-card">
      <b>${esc(s.название||(m?m.название:''))}</b>
      <div class="kv"><span class="k">${m?esc(m.название):'? материал'}</span><span class="v">${s.факт_граммы} г</span></div>
      ${ox?`<div class="kv"><span class="k">${esc(ox.название)}</span><span class="v">${s.факт_оксида} г</span></div>`:''}
    </div>`;
  }).join('');
  // «Шампунь Classic · Keune · 20 г» — бренд из снимка: строку могли удалить из справочника
  const нормы=(w.нормы||[]).map(n=>`<div class="kv"><span class="k">${esc(подписьСнимка(n))}${
    n.накидка?` <span class="xs">+${n.накидка}%</span>`:''}</span><span class="v">${money(нормаСумма(n))}</span></div>`).join('');
  openSheet(esc(w.услуга_назв), `
    <div class="sm muted" style="margin-bottom:10px">${fmtDate(w.дата)} · ${esc(w.услуга_назв)}</div>
    ${w.формула?`<div class="card" style="background:var(--brand-soft);border-color:var(--brand-line)"><div class="xs" style="color:var(--brand);font-weight:700;margin-bottom:4px">ФОРМУЛА</div><div class="sm mono">${esc(w.формула)}</div></div>`:''}
    ${steps}
    ${нормы?`<div class="section-title"><span>Нормы расхода</span></div><div class="card">${нормы}</div>`:''}
    <div class="card">
      ${w.остаток_смеси_г?`<div class="kv"><span class="k">Остаток смеси (в отход)</span><span class="v">${w.остаток_смеси_г} г</span></div>`:''}
      <div class="kv"><span class="k">Цена</span><span class="v">${money(w.цена)}</span></div>
      ${margCounted(w)?`<div class="kv"><span class="k">Себестоимость</span><span class="v">${money(w.себестоимость)}</span></div>
      <div class="kv"><span class="k">Маржа</span><span class="v" style="color:${margLevel(w.маржа,w.цена).c}">${money(w.маржа)} · ${w.цена?Math.round(w.маржа/w.цена*100):0}%</span></div>`
      :`<div class="sm muted" style="padding-top:8px">Маржа не считается — работа до ${fmtDay(DB._маржа_с)}</div>`}
    </div>
    <button class="btn soft" onclick="copyRecipe('${id}')">📋 Скопировать рецепт</button>`,
    [`<button class="btn danger wauto" onclick="delWork('${id}')">🗑</button>`,
     `<button class="btn ghost" onclick="editWork('${id}')">✏️ Изменить</button>`]);
}
function editWork(id){
  const w=DB.works.find(x=>x.id===id); if(!w) return;
  const orig={};
  // Для работ, списанных со склада, помним прежние граммы — чтобы availFor не считал их дефицитом при правке.
  if(!w.без_склада) (w.шаги||[]).forEach(s=>{ orig[s.материал_id]=(orig[s.материал_id]||0)+спис(s); });
  _nw={услуга_id:w.услуга_id,
    lines:(w.шаги||[]).map(s=>({материал_id:s.материал_id, граммы:s.факт_граммы})),
    // у старых работ норм нет — подставлять задним числом не будем, себестоимость уехала бы
    нормы:(w.нормы||[]).map(n=>({id:n.норма_id, кол:n.кол})),
    остаток:w.остаток_смеси_г||0, формула:w.формула||'', цена:w.цена||0, время:w.время||(sById(w.услуга_id)||{}).время_мин||0,
    _editId:id, _date:w.дата, _noStock:!!w.без_склада, _origByMat:orig,
    // услугу могли удалить из прайса — тогда работа сохраняется под своим прежним названием
    _svcName:w.услуга_назв};
  drawNewWork();
}
function availFor(mid){ const m=mById(mid); if(!m) return 0; return m.остаток_г + (_nw&&_nw._origByMat?(_nw._origByMat[mid]||0):0); }
function recipeText(w){
  const parts=(w.шаги||[]).map(s=>{
    const m=mById(s.материал_id); let t=(m?m.название:'?')+' — '+s.факт_граммы+' г';
    if(s.оксид_id){ const ox=mById(s.оксид_id); t+=' + '+(ox?ox.название:'оксид')+' — '+s.факт_оксида+' г'; }
    return t;
  });
  let r=parts.join('\n');
  if(w.остаток_смеси_г) r+='\nОстаток смеси: '+w.остаток_смеси_г+' г';
  return r;
}
function copyRecipe(id){
  const w=DB.works.find(x=>x.id===id); const t=recipeText(w);
  if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(t).then(()=>toast('Рецепт скопирован'),()=>fallbackCopy(t,'Рецепт скопирован')); }
  else fallbackCopy(t,'Рецепт скопирован');
}
/* Запасной путь, когда буфер обмена не дали. Тост — тот, что передал вызывающий: им пользуются и рецепт,
   и заказ — раньше заказ тоже отвечал «Рецепт скопирован». Без тоста (ок пуст) — молча: так копирует
   отправка заказа, у которой свой тост. execCommand при отказе чаще возвращает false, чем бросает. */
function fallbackCopy(t, ок){
  const ta=document.createElement('textarea'); ta.value=t; document.body.appendChild(ta); ta.select();
  let вышло=false; try{ вышло=document.execCommand('copy'); }catch(e){}
  if(ок) toast(вышло ? ок : 'Не скопировалось');
  document.body.removeChild(ta);
}
function delWork(id){
  const wch=DB.works.find(x=>x.id===id);
  const msg=(wch&&wch.без_склада)?'Удалить работу? (склад не затрагивается)':'Удалить работу? Списанные материалы вернутся на склад.';
  confirmDo(msg, ()=>{
    const w=DB.works.find(x=>x.id===id);
    // возврат на склад — только если работа реально списывалась
    if(w && !w.без_склада){
      вернутьШаги(w.шаги, DB.materials);
      // легаси-шаги «краска + оксид» (issues №15): оксид возвращает только удаление
      (w.шаги||[]).forEach(s=>{ const ox=mById(s.оксид_id); if(ox)ox.остаток_г=округлиГ(ox.остаток_г+(s.факт_оксида||0)); });
    }
    DB.works=DB.works.filter(x=>x.id!==id); save(); closeSheet(); go('works'); toast((w&&w.без_склада)?'Удалено':'Удалено, склад пополнен');
  });
}

/* Мастер расчёта новой работы. Строка расхода = {материал_id, граммы}.
   Черновик новой работы (_черновикРаботы) живёт между открытиями, как приход списком: закрыла шторку —
   «＋ Работа» открывает её же. «Отмена» и «Провести» его очищают. Правка проведённой работы — свой _nw,
   черновик новой не трогает. */
let _nw=null, _черновикРаботы=null, _работаПослеУслуги=false;
function newWork(svcId){
  // услуг нет — сначала услуга: без неё работу не рассчитать; после сохранения — сюда же (saveService)
  if(!DB.services.length){ _работаПослеУслуги=true; return editService(null, true); }
  const из=svcId && sById(svcId) ? svcId : null;
  if(!_черновикРаботы) _черновикРаботы=черновикРаботыСУстройства();   // после перезапуска — с устройства
  if(_черновикРаботы){
    _nw=_черновикРаботы;
    if(из && из!==_nw.услуга_id) сменитьУслугу(из);   // «Провести работу» из карточки услуги
    if(!sById(_nw.услуга_id)) сменитьУслугу(DB.services[0].id);
    return drawNewWork();
  }
  _nw={услуга_id:из||DB.services[0].id, lines:[], нормы:[], остаток:0, формула:'',
       _date:todayISO(), _день:todayISO(), _noStock:false};
  _черновикРаботы=_nw;
  loadNwLines();
  drawNewWork();
}
/* «Отмена»: черновик новой работы больше не нужен. */
function отменаРаботы(){ if(_nw===_черновикРаботы) убратьЧерновикРаботы(); closeSheet(); }
/* Черновик работы живёт и на устройстве, как черновик «Прихода»: телефон выгружает приложение, и набранная работа
   терялась. Не в базе — другим телефонам он не нужен. Нетронутую форму (только подстановка из услуги) не храним. */
const ЧЕРНОВИК_РАБОТЫ_KEY='colorist_rabota_draft';
function _работаНетронута(р){
  const s=sById(р.услуга_id), пара=list=>JSON.stringify(list.map(x=>[x.id, x.кол]));
  return !!s && !(р.формула||'').trim() && !р.lines.length && !р._noStock && р._date===р._день
    && р.цена===svcFrom(s) && р.время===(s.время_мин||0) && пара(р.нормы)===пара(нормыУслуги(s));
}
function сохранитьЧерновикРаботы(){
  if(!_черновикРаботы) return;
  try{ if(_работаНетронута(_черновикРаботы)) localStorage.removeItem(ЧЕРНОВИК_РАБОТЫ_KEY);
       else localStorage.setItem(ЧЕРНОВИК_РАБОТЫ_KEY, JSON.stringify(_черновикРаботы)); }catch(e){}
}
function убратьЧерновикРаботы(){ _черновикРаботы=null; try{ localStorage.removeItem(ЧЕРНОВИК_РАБОТЫ_KEY); }catch(e){} }
function черновикРаботыСУстройства(){
  try{
    const р=JSON.parse(localStorage.getItem(ЧЕРНОВИК_РАБОТЫ_KEY)||'null');
    if(!р || !Array.isArray(р.lines) || !Array.isArray(р.нормы)) return null;
    // пока приложение было закрыто, материал или строку норм могли удалить на другом телефоне
    р.lines.forEach(l=>{ if(l.материал_id && !mById(l.материал_id)) l.материал_id=null; });
    р.нормы=р.нормы.filter(x=>нById(x.id));
    return р;
  }catch(e){ return null; }
}
/* Приложение уходит в фон — телефон может его больше не вернуть: дописываем начатое поле и храним черновик. */
if(typeof window!=='undefined' && window.addEventListener){
  const уход=()=>{ дописатьПоле(); сохранитьЧерновикРаботы(); };
  window.addEventListener('pagehide', уход);
  if(document.addEventListener) document.addEventListener('visibilitychange', ()=>{ if(document.hidden) уход(); });
}
/* Другая услуга в форме: подставленное прежней услугой меняется на новое, вписанное мастером — граммы, продукты,
   цена, время — остаётся. Прежней услуги уже нет в прайсе: при правке проведённой работы меняем только услугу. */
function сменитьУслугу(id){
  const было=sById(_nw.услуга_id), s=sById(id); if(!s) return;
  _nw.услуга_id=id;
  if(!было && _nw._editId) return;
  _nw.нормы=нормыПриСмене(_nw.нормы, было ? нормыУслуги(было) : [], нормыУслуги(s));
  if(!было || _nw.цена===svcFrom(было)) _nw.цена=svcFrom(s);
  if(!было || _nw.время===(было.время_мин||0)) _nw.время=s.время_мин||0;
}
/* Услуга даёт только ориентир по цене и времени — формулу вставляют под клиента. */
function loadNwLines(){
  const s=sById(_nw.услуга_id);
  _nw.цена = svcFrom(s);
  _nw.время = s.время_мин||0;
  _nw.нормы = нормыУслуги(s);   // нормы расхода услуги подставляются сами, граммы можно поправить
}
/* Разбор вставленной формулы в строки расхода. */
function parseFormula(){
  const el=document.getElementById('nw_formula');
  if(el) _nw.формула=el.value;
  const text=(_nw.формула||'').trim();
  if(!text) return toast('Вставьте формулу');
  const lines=parseFormulaText(text, DB.materials, DB.словарь);
  if(!lines.length) return toast('В формуле не нашлось ни материалов, ни граммов');
  _nw.lines=lines; drawNewWork();
  // «разобрана ✓» — только когда у каждой строки есть материал и граммы больше нуля
  const bad=lines.filter(строкаФормулыНеГотова).length;
  if(bad) toast(`Уточните ${bad} ${plural(bad,'строку','строки','строк')}`);   // про успех не сообщаем: внимание — на то, что не нашлось
}
/* «Запомнить» под строкой формулы: какое слово строки записать в словарь мастера — как оно написано в строке, или
   null (кнопки нет). Строка была вопросом или без материала, и материал выбран руками (ln.ручной). Слово — то, которого
   разбор не знает: нет ни в названиях склада, ни в справочнике брендов («Ш», «BBS18»). Таких нет, а выбор был между
   похожими («прямой синий» — синий пигмент Ollin и Concept) — слово названия выбранного, которое реже всего на складе
   («синий», а не «прямой»); бренд и серию не предлагаем: «OLLIN» = одна краска сломал бы остальные OLLIN.
   Предлагаем, только если запись слова и правда находит выбранный материал при следующем разборе этой строки.
   Чистая функция: DOM нет, DB не читает. */
function словоЗапомнить(ln, mats, словарь){
  if(!ln || !ln.ручной || !ln.материал_id || !ln.raw) return null;
  const m=mats.find(x=>x.id===ln.материал_id); if(!m) return null;
  const слова=(String(ln.raw).replace(/\d+(?:[.,]\d+)?\s*(?:грамм[а-яё]*|гр|г|g|мл|ml|%|vol)(?![a-zа-яё])/gi, ' ')
    .match(/[a-zа-яё0-9]+/gi)||[]).filter(w=>/[a-zа-яё]/i.test(w) && !_СЛУЖЕБНЫЕ.has(w.toLowerCase()))
    // слово типа («краска», «оксид», «пудра») — про любой материал этого типа, не про выбранный
    .filter(w=>!_РОДОВЫЕ.has(_нрмСлово(w)) && !/^(оксид|окислитель)$/.test(_нрмСлово(w)) && !_типПоСловам(w));
  const брФразы=_брендовыеФразы(mats), серии=_всеСерии(mats), знакомые=знакомыеСлова(mats, брФразы, серии);
  const брендИСерия=new Set(); [...брФразы, ...серии].forEach(x=>x.т.forEach(w=>брендИСерия.add(w)));
  const своё=new Set(_токены(m.название));
  const сколько=w=>mats.filter(x=>_токены(x.название).includes(w)).length;
  const н=_нрмСлово;
  const незнакомые=слова.filter(w=>!знакомые.has(н(w)));
  // реже на складе — точнее; поровну — дальше в строке («прямой синий»: прилагательное цвета после рода)
  const изНазвания=слова.map((w,i)=>({w,i})).filter(({w})=>н(w).length>=3 && своё.has(н(w)) && !брендИСерия.has(н(w)))
    .sort((a,b)=>сколько(н(a.w))-сколько(н(b.w)) || b.i-a.i).map(x=>x.w);
  const уже=new Set((словарь||[]).map(з=>з.слово));
  for(const w of [...незнакомые, ...изНазвания]){
    const с=словоСловаря(w);
    if(!с || уже.has(с)) continue;
    const [l]=parseFormulaText(ln.raw, mats, [...(словарь||[]), {слово:с, материал_id:m.id}]);
    if(l && l.материал_id===m.id) return w;
  }
  return null;
}
/* Подпись материала на кнопке: собранное название без бренда («Lumia 6.2», «Оксид 3%»); у двух кандидатов
   подписи совпали (два «Оксид 3%») — с брендом. Слово «Краска» в начале не пишем: почти весь склад — краска. */
function подписьКнопки(m, все){
  const осн=m=>String(m.серия!==undefined ? основаНазвания(m) : m.название).replace(/^краска\s+/i,'').trim() || m.название;
  const о=осн(m);
  return (все||[]).some(x=>x && x.id!==m.id && осн(x).toLowerCase()===о.toLowerCase()) ? подписьВыбора(m) : о;
}
/* Кнопки кандидатов в строке формулы: первые три — кнопками, остальное и весь склад — «ещё…» (прозрачный
   выбор поверх кнопки, как у поля материала). Нажал — материал выбран, граммы строки на месте. */
function кнопкиКандидатов(ids, i){
  const ms=(ids||[]).map(mById).filter(Boolean);
  return `<div class="ln-cands">${ms.slice(0,3).map(c=>
    `<button class="btn sm ghost" onclick="выбратьВСтроке(${i},'${esc(c.id)}')">${esc(подписьКнопки(c, ms))}</button>`).join('')}
    <span class="btn sm ghost ln-more">ещё…<select aria-label="Другой материал" onchange="выбратьВСтроке(${i},this.value)"><option value="">— выбрать —</option>${matOptions(null, ms.slice(3).map(c=>c.id))}</select></span></div>`;
}
/* Материал строки выбран руками: кандидаты, чужой бренд и «нет на складе» больше не нужны. ручной — строка была
   вопросом или без материала: под ней может появиться «Запомнить». */
function выбратьВСтроке(i, id){
  const ln=_nw.lines[i]; if(!ln) return;
  ln.ручной=!ln.материал_id;
  ln.материал_id=id||null; ln.кандидаты=null; ln.бренд=null; ln.нет_на_складе=null;
  наМесте(drawNewWork);
}
/* «Завести» у строки «нет на складе»: карточка нового материала с типом, брендом, серией, номером или процентом
   из строки; после сохранения строка привязана к нему (saveMaterialW), черновик работы на месте. */
function заведиИзФормулы(i){
  const ln=_nw.lines[i]; if(!ln || !ln.нет_на_складе) return;
  editMaterial(null, {...ln.нет_на_складе, работа:i});
}
function запомнитьСловоСтроки(i){
  const ln=_nw.lines[i]; if(!ln) return;
  const w=словоЗапомнить(ln, DB.materials, DB.словарь); if(!w) return;
  if(записатьСлово(w, ln.материал_id).ок){ ln.ручной=false; toast('Слово записано в словарь'); }
  наМесте(drawNewWork);
}
function drawNewWork(){
  const было=ценыИсходной(nwИсходная());
  const linesHtml=_nw.lines.map((ln,i)=>{
    const m=mById(ln.материал_id);
    // при правке строка стоит по цене из работы — та же, что пойдёт в себестоимость
    const цг=m ? (ln.материал_id in было ? было[ln.материал_id] : gpr(m)) : 0;
    const warn=!_nw._noStock && m && ln.граммы>availFor(ln.материал_id);
    // Строка без материала — одна из четырёх: чужой бренд (подпись «в строке …, на складе …» и кнопки
    // кандидатов), вопрос (кнопки кандидатов: «Lumia 6.2», «Be Hair 3С 6.2»), «нет на складе» (кнопка
    // «Завести» и выбор из склада), ничего не нашлось (выбор из склада). Пока материала нет, работа не проводится.
    const чуж=!m && !!ln.бренд && !!(ln.кандидаты||[]).length;
    const amb=!m && !чуж && !!(ln.кандидаты||[]).length;
    const нет=!m && !чуж && !amb && !!ln.нет_на_складе;
    const bad=!m && !amb && !чуж && !нет;
    // материал есть, а граммов нет (или минус) — строка тоже не готова: проведётся с 0 г
    const гОш=m ? строкаФормулыНеГотова(ln) : (ln.граммы<0 ? 'не может быть меньше нуля' : '');
    const запомнить=m ? словоЗапомнить(ln, DB.materials, DB.словарь) : null;
    const style = (amb||нет) ? 'border-color:var(--amber-line);background:var(--amber-soft)'
                : (bad||чуж||гОш) ? 'border-color:var(--red-line);background:var(--red-soft)' : '';
    const выбрать=(знач)=>`выбратьВСтроке(${i},${знач})`;
    const сырая=ln.raw ? `<span class="xs muted ell">«${esc(ln.raw)}»</span>` : '';
    // Выпадашка — во всю ширину строки: рядом с граммами она обрезала «Lumia 7.34» до «7.3»,
    // а для колориста это другой оттенок. Граммы — второй строкой, рядом остаток и цена строки.
    const верх = (amb||чуж) ? `<div class="ln-q">${чуж?`<span class="xs" style="color:var(--red)">${подписьЧужогоБренда(ln)}</span>`:сырая}
        ${кнопкиКандидатов(ln.кандидаты, i)}</div>`
      : нет ? `<div class="ln-q"><div class="row between" style="gap:8px;margin-bottom:7px"><span class="xs" style="color:var(--amber);font-weight:700">нет на складе</span>${сырая}</div>
        <div class="ln-cands"><button class="btn sm ghost" onclick="заведиИзФормулы(${i})">Завести</button></div>
        <label class="fld" style="margin:8px 0 0">${выборМатериала(null, null, выбрать('this.value'))}</label></div>`
      : `<label class="fld" style="margin-bottom:8px">${bad?`<span><span style="color:var(--red)">выберите материал</span></span>`:''}
        ${выборМатериала(ln.материал_id, null, выбрать('this.value'))}</label>`;
    return `<div class="step-card" id="nwl${i}" style="${style}">
      ${верх}
      <div class="row" style="gap:10px">
        <label class="gram"><input type="number" inputmode="numeric" value="${ln.граммы}" aria-label="Граммы"${warn||гОш?' style="border-color:var(--red)"':''}
          onchange="_nw.lines[${i}].граммы=+this.value;наМесте(drawNewWork)"><span>г</span></label>
        <div class="xs grow" style="${warn?'color:var(--red)':''}">${
          гОш?`<span class="fld-st" style="margin:0">${гОш}</span>`
          :warn?`⚠ не хватает ${fmtG(ln.граммы-availFor(ln.материал_id))} г (есть ${fmtG(availFor(ln.материал_id))} г) — остаток уйдёт в 0`
          :m?`<span class="muted">остаток ${fmtG(m.остаток_г)} г · ${цг>0?money1(цг)+'/г':'<span style="color:var(--amber)">нет цены</span>'}<br>строка <b style="color:var(--ink)">${money(ln.граммы*цг)}</b></span>`:''}</div>
        <span class="iconbtn" onclick="_nw.lines.splice(${i},1);drawNewWork()" aria-label="Убрать строку">✕</span>
      </div>
      ${bad&&ln.raw?`<div class="xs muted" style="margin-top:8px">Из формулы: «${esc(ln.raw)}»</div>`:''}
      ${запомнить?`<button class="btn sm soft" style="margin-top:8px" onclick="запомнитьСловоСтроки(${i})">Запомнить: «${esc(запомнить)}» = ${esc(подписьКнопки(m, []))}</button>`:''}
    </div>`;
  }).join('');

  // Поля «Остаток смеси в отход» больше нет (решение 08.11: не заполнялось ни разу). У старых работ
  // значение живёт в _nw.остаток: правка его сохраняет, карточка работы показывает, если оно было.
  openSheet(_nw._editId?'Изменить работу':'Расчёт работы', `
    <label class="fld"><span>Услуга</span>
      <select onchange="сменитьУслугу(this.value);drawNewWork()">
        ${sById(_nw.услуга_id)?'':`<option value="${_nw.услуга_id}" selected>${esc(_nw._svcName||'?')} (удалена из прайса)</option>`}
        ${DB.services.map(x=>`<option value="${x.id}" ${x.id===_nw.услуга_id?'selected':''}>${esc(x.название)}</option>`).join('')}
      </select></label>

    <div class="fld-row" style="align-items:flex-end">
      <label class="fld" style="flex:1"><span>Дата работы</span>
        <input type="date" value="${_nw._date||''}" onchange="_nw._date=this.value"></label>
      <label class="chk" style="flex:1;margin-bottom:12px" onclick="event.stopPropagation()">
        <input type="checkbox" ${_nw._noStock?'checked':''} onchange="_nw._noStock=this.checked;drawNewWork()">
        <span>Задним числом<br><span class="xs muted">не списывать склад</span></span>
      </label>
    </div>

    <div class="card" style="background:var(--brand-soft);border-color:var(--brand-line)">
      <div class="xs" style="color:var(--brand);font-weight:700;margin-bottom:6px">ФОРМУЛА</div>
      <div class="sugwrap"><textarea id="nw_formula" oninput="_nw.формула=this.value;спПродолжение(this)" onclick="спПродолжение(this)" onkeyup="спПродолжение(this)" onblur="спСкрытьПродолжение(this)" rows="2" placeholder="10.2 (20гр) + 9.23 (5гр) + 1,5% (60гр)" style="resize:vertical" onchange="_nw.формула=this.value">${esc(_nw.формула||'')}</textarea><div class="sug bchips" onmousedown="event.preventDefault()"></div></div>
      <button class="btn sm" style="margin-top:8px" onclick="parseFormula()">🔎 Разобрать формулу</button>
    </div>

    <div class="section-title"><span>Сверка расхода</span><span class="link" onclick="_nw.lines.push({материал_id:null,граммы:0});drawNewWork()">＋ строка</span></div>
    ${linesHtml}

    ${нормыБлок()}

    <label class="fld" style="margin-top:12px"><span>Сколько взяла с клиента, ₽${(()=>{const s=sById(_nw.услуга_id);return s&&svcTo(s)>svcFrom(s)?` <span class="xs muted">(по прайсу ${svcPriceText(s)})</span>`:'';})()}</span>
      <input id="nw_price" type="number" inputmode="numeric" value="${_nw.цена}" onchange="_nw.цена=+this.value;recalcNw();статусПоля(this,ошибкаЧисла(this.value))">${
        _nw.цена<0?'<div class="fld-st">не может быть меньше нуля</div>':''}</label>
    <label class="fld"><span>Время работы, мин</span>
      <input type="number" inputmode="numeric" value="${_nw.время||''}" placeholder="90" onchange="_nw.время=+this.value;статусПоля(this,ошибкаЧисла(this.value))">${
        _nw.время<0?'<div class="fld-st">не может быть меньше нуля</div>':''}</label>
    <div class="card" id="nw_summary"></div>
  `, [`<button class="btn ghost" onclick="отменаРаботы()">Отмена</button>`,
      `<button class="btn" onclick="saveWork()">💾 ${_nw._editId?'Сохранить':(_nw._noStock?'Добавить работу':'Провести')}</button>`]);
  recalcNw();
}
/* Нормы расхода в форме работы. Подставились из услуги — это старт: чем мыть и чем мазать, мастер решает
   на каждого клиента. Граммы правятся в строке, лишняя убирается ✕, остальное — «＋ ещё» (шторка выбора). */
/* Строка нормы для формы: при правке проведённой работы — какой она была в тот день (цена, и даже если из
   справочника её уже удалили), иначе — из справочника. По ней же пойдёт себестоимость (составРаботы). */
function нормаРаботы(id){ return снимокИсходной(nwИсходная(), id) || нById(id); }
/* «вернуть» — только убранные строки услуги: вписанное мастером не трогаем. */
function убранныеНормы(){ return нормыУслуги(sById(_nw.услуга_id)).filter(x=>!_nw.нормы.find(o=>o.id===x.id)); }
function нормыБлок(){
  const список=_nw.нормы||[];
  const итог=список.reduce((s,x)=>{const n=нормаРаботы(x.id); return s+(n?нормаСумма({кол:x.кол,цена:n.цена,накидка:n.накидка}):0);},0);
  const строки=список.map((x,i)=>{
    const n=нормаРаботы(x.id); if(!n) return '';
    const с=нормаСумма({кол:x.кол, цена:n.цена, накидка:n.накидка});
    const фикс=n.ед==='раб';
    // название переносится, а не режется: «Кондиционер Cl…» не отличить от «Кондиционер Color Save»
    return `<div class="step-card" style="padding:9px 11px;margin-bottom:8px">
      <div class="row" style="gap:9px">
        <div class="grow" style="min-width:0">
          <div class="sm" style="font-weight:600;overflow-wrap:anywhere">${esc(n.название)}</div>
          <div class="xs muted">${esc(подписьНормы(n))}${n.накидка?` · +${n.накидка}%`:''}</div>
        </div>
        ${фикс?'':`<label class="gram"><input type="number" inputmode="decimal" value="${x.кол}" aria-label="${ЕД[n.ед]}"
          style="width:64px;padding:9px 4px${x.кол<0?';border-color:var(--red)':''}"
          onchange="_nw.нормы[${i}].кол=+this.value;наМесте(drawNewWork)"><span>${ЕД[n.ед]}</span></label>`}
        <span class="mono" style="flex:none;width:62px;text-align:right">${money(с)}</span>
        <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="_nw.нормы.splice(${i},1);drawNewWork()" aria-label="Убрать строку">✕</span>
      </div>
      ${x.кол<0?'<div class="fld-st">не может быть меньше нуля</div>':''}
    </div>`;
  }).join('');
  const убрали=убранныеНормы();
  return `<div class="section-title"><span>Нормы расхода</span><span class="muted mono">${money(итог)}</span></div>
    ${строки}
    <button class="btn soft sm" style="margin:0 0 8px" onclick="выборНорм(_nw.нормы, drawNewWork)">＋ ещё</button>
    ${убрали.length?`<div class="sm muted" style="margin:-2px 2px 10px">Убрано из работы: ${
      убрали.map(x=>esc((нById(x.id)||{}).название)).join(', ')} · <span class="link" onclick="_nw.нормы.push(...убранныеНормы());drawNewWork()">вернуть</span></div>`:''}`;
}

/* ==================== ВЫБОР НОРМ (шторка «＋ ещё») ====================
   Одна на работу и услугу. цель — список {id, кол} (в работе _nw.нормы, в услуге _se.нормы), меняется на
   месте: вписала граммы — строка в цели, 0 или пусто — убрана. откуда — 'услуга' или работа (по умолчанию):
   из услуги общих строк в выборе нет (нормыДляВыбора). назад — что открыть по «Готово»; крестик,
   фон и «назад» браузера ведут туда же (возвратШторки): потерять нечего, а форма должна открыться снова.
   Сверху поиск (название, бренд, группа — тогда всё раскрыто, «Недавние» не нужны), итог выбранного,
   «Недавние» (всегда раскрыты), дальше группы справочника — свёрнуты, в заголовке «1 в работе · 8».
   В пустом поле серым — сколько ставили в прошлый раз; касание по названию ставит именно это. */
let _вн=null;   // {цель, назад, дляУслуги, поиск, открыто:Set}
function выборНорм(цель, назад, откуда){
  const дляУслуги=откуда==='услуга';
  // единственная группа (из тех, что эта шторка показывает) — раскрыта сразу
  _вн={цель, назад, дляУслуги, поиск:'', открыто:new Set(группыРаскрытьСразу(группыНорм(нормыДляВыбора(DB.нормы, дляУслуги))))};
  openSheet('Нормы расхода', `
    <div class="searchbar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="vn_q" placeholder="Поиск" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Поиск по нормам"
        oninput="_вн.поиск=this.value;выборНормРис()"></div>
    <div id="vn_list">${выборНормHtml()}</div>`,
    [`<button class="btn" onclick="выборНормГотово()">Готово</button>`]);
  возвратШторки(выборНормГотово);
}
function выборНормГотово(){ const f=_вн && _вн.назад; _вн=null; if(f) f(); else closeSheet(); }
function выборНормКол(id){ const x=((_вн&&_вн.цель)||[]).find(o=>o.id===id); return x ? x.кол : 0; }
/* Перерисовка после каждого ввода: узлы правятся на месте (обновитьНаМесте) — поле, в которое уже нажали
   следующим, не пропадает вместе с клавиатурой; прокрутка остаётся, где была. */
function выборНормРис(){
  const el=document.getElementById('vn_list'); if(!el || !_вн) return;
  наМесте(()=>обновитьНаМесте(el, выборНормHtml()));
  сохранитьЧерновикРаботы();
}
function выборНормСтавь(id, v){
  if(!_вн) return;
  const кол=Math.max(0, +v||0), ц=_вн.цель, i=ц.findIndex(o=>o.id===id);
  if(кол>0){ if(i>=0) ц[i].кол=кол; else ц.push({id, кол}); }
  else if(i>=0) ц.splice(i,1);
  выборНормРис();
}
/* Касание по названию: «за работу» — отметка, как квадрат справа (поля у неё нет, а палец идёт в название);
   граммы и штуки — строки ещё нет: ставим прошлые граммы (не было их — ничего). */
function выборНормКасание(id){
  const n=выборНормЦена(id);
  if(n && n.ед==='раб') return выборНормСтавь(id, выборНормКол(id)>0 ? 0 : 1);
  if(выборНормКол(id)>0) return;
  const был=прошлыеГраммы(DB.works, id);
  if(был>0) выборНормСтавь(id, был);
}
function выборНормГруппа(г){ if(!_вн) return; if(_вн.открыто.has(г)) _вн.открыто.delete(г); else _вн.открыто.add(г); выборНормРис(); }
/* Строки, которые эта шторка показывает: из услуги — без общих. */
function выборНормСписок(){ return нормыДляВыбора(DB.нормы, _вн && _вн.дляУслуги); }
/* Строка с ценой для выбора: в правке работы — цена того дня, как в её форме. */
function выборНормЦена(id){ return _вн && !_вн.дляУслуги ? нормаРаботы(id) : нById(id); }
function выборНормИтог(){
  // итог — только по видимым строкам: общая строка, попавшая в нормы услуги раньше, в форме услуги не
  // видна и не считается — здесь тоже
  const видно=new Set(выборНормСписок().map(n=>n.id)), все=!(_вн&&_вн.дляУслуги);
  const выбрано=((_вн&&_вн.цель)||[]).map(x=>({x, n:выборНормЦена(x.id)})).filter(o=>o.n && (все || видно.has(o.x.id)) && o.x.кол>0);
  if(!выбрано.length) return 'ничего не выбрано';
  const сумма=выбрано.reduce((s,{x,n})=>s+нормаСумма({кол:x.кол, цена:n.цена, накидка:n.накидка}),0);
  return `${выбрано.length} ${plural(выбрано.length,'строка','строки','строк')} · ${money(сумма)}`;
}
function выборНормСтрока(норма){
  // id — у строки справочника: у снимка из работы своего id нет
  const n={...(выборНормЦена(норма.id)||норма), id:норма.id};
  const кол=выборНормКол(n.id), фикс=n.ед==='раб', id=esc(n.id);
  const сумма=кол>0 ? нормаСумма({кол, цена:n.цена, накидка:n.накидка}) : 0;
  const был=фикс ? 0 : прошлыеГраммы(DB.works, n.id);
  return `<div class="orow${кол>0?'':' off'}" data-id="${id}">
      <div class="nm" style="cursor:pointer" onclick="выборНормКасание('${id}')">
        <div>${esc(n.название)}</div>
        <div class="muted">${esc(подписьНормы(n))}${n.накидка?` · +${n.накидка}%`:''}${кол>0?` · <b style="color:var(--ink)">${money(сумма)}</b>`:''}</div>
      </div>
      ${фикс ? `<span class="box${кол>0?' on':''}" role="checkbox" aria-checked="${кол>0}" aria-label="${esc(n.название)}" onclick="выборНормСтавь('${id}', ${кол>0?0:1})"></span>`
        : `<label class="gram"><input type="number" inputmode="decimal" value="${кол||''}" placeholder="${fmtG(был)}" aria-label="${ЕД[n.ед]}"
             onchange="выборНормСтавь('${id}', this.value)"><span>${ЕД[n.ед]}</span></label>`}
    </div>`;
}
function выборНормHtml(){
  if(!_вн) return '';
  const q=String(_вн.поиск||'').trim();
  const список=выборНормСписок(), все=фильтрНорм(список, q);
  let h=`<div class="sm muted" id="vn_total" style="margin:-4px 4px 10px">${выборНормИтог()}</div>`;
  if(!(DB.нормы||[]).length) return h+`<div class="sm muted" style="margin:8px 4px">Справочник норм пуст</div>`;
  // из услуги, когда в справочнике одни общие строки
  if(!список.length) return h+`<div class="sm muted" style="margin:8px 4px">Других строк в справочнике нет</div>`;
  if(!все.length) return h+`<div class="sm muted" style="margin:8px 4px">Ничего не нашлось</div>`;
  const карта=список=>`<div class="card">${список.map(выборНормСтрока).join('')}</div>`;
  if(!q){
    const нед=недавниеНормы(DB.works, список, 6);
    if(нед.length) h+=`<div class="section-title"><span>Недавние</span></div>`+карта(нед);
  }
  // порядок групп — по всему справочнику, а не по найденному: при поиске шампуни не уезжают за маски
  const найдено=new Set(все);
  группыНорм(список).map(([г, с])=>[г, с.filter(n=>найдено.has(n))]).filter(([,с])=>с.length).forEach(([г, список])=>{
    const открыта=!!q || _вн.открыто.has(г);
    const выбрано=список.filter(n=>выборНормКол(n.id)>0).length;
    h+=заголовокГруппыНорм(г, `${выбрано?`<b style="color:var(--ink)">${выбрано} в работе</b> · `:''}${список.length}`, открыта, 'выборНормГруппа(this.dataset.g)')
      +(открыта ? карта(список) : '');
  });
  return h;
}
/* Правка: исходная работа ещё в базе до сохранения — по ней цены шагов и снимок норм. */
function nwИсходная(){ return _nw && _nw._editId ? DB.works.find(x=>x.id===_nw._editId)||null : null; }
function nwСостав(){ return составРаботы(_nw.lines, _nw.нормы, nwИсходная(), DB.materials); }
function recalcNw(){
  сохранитьЧерновикРаботы();
  const состав=nwСостав();
  const cost=calcCost(состав, DB.materials);
  const price=_nw.цена||0; const marg=price-cost;
  const lvl=margLevel(marg, price);
  const el=document.getElementById('nw_summary'); if(!el)return;
  const short=_nw._noStock?0:_nw.lines.filter(l=>{const m=mById(l.материал_id); return m && l.граммы>availFor(l.материал_id);}).length;
  const нормыС=Math.round(состав.нормы.reduce((s,n)=>s+нормаСумма(n),0));
  el.innerHTML=`
    ${нормыС?`<div class="kv"><span class="k">Материалы по формуле</span><span class="v">${money(cost-нормыС)}</span></div>
    <div class="kv"><span class="k">Нормы расхода</span><span class="v">${money(нормыС)}</span></div>`:''}
    <div class="kv"><span class="k">Себестоимость</span><span class="v">${money(cost)}</span></div>
    <div class="kv"><span class="k">Цена (доход)</span><span class="v">${money(price)}</span></div>
    <div class="kv"><span class="k">Маржа</span><span class="v" style="color:${lvl.c}">${money(marg)} · ${price?Math.round(marg/price*100):0}%${lvl.t?' · '+lvl.t:''}</span></div>
    ${lvl.b==='r'?`<div class="sm" style="color:var(--red);margin-top:8px;font-weight:700">🔴 Работа в минус: цена ниже себестоимости на ${money(-marg)}</div>`
      :lvl.b==='a'?`<div class="sm" style="color:var(--amber);margin-top:8px">🟡 Низкая маржа — материалы съедают ${price?Math.round(cost/price*100):0}% цены</div>`:''}
    ${short?`<div class="sm" style="color:var(--red);margin-top:6px">⚠ ${short} ${plural(short,'позиции','позиций','позиций')} не хватает на складе — проведётся, остаток уйдёт в 0</div>`:''}`;
}
function saveWork(){
  const s=sById(_nw.услуга_id);
  // Проверка ДО любых изменений базы: ниже правка уже возвращает граммы на склад и убирает
  // старую работу — упади мы после этого, следующий save() записал бы потерю работы.
  const услуга_назв = s ? s.название : _nw._svcName;
  if(!услуга_назв) return toast('Выберите услугу');
  const noStock=!!_nw._noStock;
  // Строка с материалом и 0 г (или с минусом), минус в цене, времени, нормах — не проводим: статус
  // уже у поля (drawNewWork), показываем первое. Минус в граммах возвращал краску на склад.
  const неГотово=_nw.lines.some(l=>l.материал_id && строкаФормулыНеГотова(l)) || _nw.lines.some(l=>l.граммы<0)
    || _nw.цена<0 || _nw.время<0 || (_nw.нормы||[]).some(x=>x.кол<0);
  // Строка без материала (вопрос, «нет на складе», ничего не нашлось) — не проводим: раньше она молча
  // пропускалась, и работа списывала меньше, чем в формуле. Показываем первую такую строку.
  const безМатериала=_nw.lines.findIndex(l=>!l.материал_id);
  if(безМатериала>=0 && !неГотово){
    наМесте(drawNewWork);
    const el=document.getElementById('nwl'+безМатериала);
    if(el && el.scrollIntoView) el.scrollIntoView({block:'center'});
    const raw=_nw.lines[безМатериала].raw;
    return toast(raw ? `Выберите материал в строке «${raw}»` : 'Выберите материал или уберите пустую строку');
  }
  if(неГотово){
    наМесте(drawNewWork);
    const ош=document.querySelector('#sheetBody .fld-st');
    if(ош && ош.scrollIntoView) ош.scrollIntoView({block:'center'});
    return;
  }
  // материал без цены в формуле: строка войдёт в себестоимость нулём — молча так было, теперь спрашиваем один раз
  const безЦены=_nw.lines.filter(l=>l.материал_id && l.граммы>0).map(l=>mById(l.материал_id)).filter(m=>m && !(gpr(m)>0));
  if(безЦены.length && !_nw._безЦеныОк){
    const имена=безЦены.slice(0,3).map(m=>m.название).join(', ')+(безЦены.length>3 ? ' и ещё '+(безЦены.length-3) : '');
    return confirmDo(`Без цены: ${имена}. Себестоимость работы выйдет меньше настоящей. Провести так?`, ()=>{ _nw._безЦеныОк=true; saveWork(); }, 'Провести', true);
  }
  // Цены шагов и снимок норм — с учётом исходной работы (см. составРаботы): собираем, пока она в базе.
  const {шаги, нормы}=nwСостав();
  // Формула необязательна: у консультации, укладки и подобных материалов нет вовсе.
  // Пустая работа = чистый доход без себестоимости, это законный случай.
  // Режим редактирования: возвращаем на склад старую работу (только если она списывалась), потом списываем новую
  if(_nw._editId){
    const orig=DB.works.find(x=>x.id===_nw._editId);
    if(orig){
      if(!orig.без_склада) вернутьШаги(orig.шаги, DB.materials);
      DB.works=DB.works.filter(x=>x.id!==_nw._editId);
    }
  }
  const today=todayISO();
  const w={ id:_nw._editId||uid('w'), дата:_nw._date||today, услуга_id:_nw.услуга_id, услуга_назв,
    шаги, остаток_смеси_г:_nw.остаток||0, время:_nw.время||0,
    нормы, цена:_nw.цена||0, формула:_nw.формула||'', без_склада:noStock };
  w.себестоимость=calcCost({шаги, нормы}, DB.materials);
  w.маржа=w.цена-w.себестоимость;
  // в шагах остаётся `списано` — сколько ушло со склада на деле (см. списатьШаги в costing.js)
  const zeroed = noStock ? 0 : списатьШаги(шаги, DB.materials);
  const wasEdit=!!_nw._editId;
  const былП=_wPeriod, былМ=_monthOff;   // работа задним числом иначе пропала бы из фильтра
  _wPeriod=periodShowing(w.дата, _wPeriod);
  if(_nw===_черновикРаботы) убратьЧерновикРаботы();    // проведена — черновик больше не нужен
  DB.works.push(w); save(); closeSheet(); go('works');
  const notes=[];
  if(zeroed) notes.push(`${zeroed} ${plural(zeroed,'позиция','позиции','позиций')} в 0`);
  if(w.маржа<0) notes.push('⚠ в минус');
  const base = wasEdit ? 'Работа изменена' : (noStock ? 'Работа добавлена (задним числом)' : 'Работа проведена');
  // «склад обновлён» — только если реально списывали
  const tail = notes.length ? ' · '+notes.join(' · ') : ((noStock || !шаги.length) ? '' : ', склад обновлён');
  const сменился = _wPeriod!==былП || _monthOff!==былМ;
  toast(base + tail + (сменился ? ' · показан '+(_wPeriod==='month'?monthLabel():'весь период') : ''));
}
