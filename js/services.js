/* ==================== ЦЕХ «УСЛУГИ» ====================
   Прайс-лист: вилки цены и времени, иконка, нормы расхода услуги, факт по журналу.
   Подробно: docs/workshops/services.md */

/* ==================== УСЛУГИ ==================== */
/* Услуга — строка прайс-листа: {название, иконка, цена_от, цена_до, время_мин}.
   Рецепт тут не хранится: формула у каждого клиента своя, её вставляют при расчёте работы.
   svcFrom/svcTo понимают и старый формат (одно поле «цена»). */
function svcFrom(s){ return s.цена_от!=null ? (s.цена_от||0) : (s.цена||0); }
function svcTo(s){ return s.цена_до ? s.цена_до : svcFrom(s); }
function svcPriceText(s){
  const a=svcFrom(s), b=svcTo(s);
  return b>a ? money(a)+' – '+money(b) : money(a);
}
function svcTimeTo(s){ return s.время_до ? s.время_до : (s.время_мин||0); }
function fmtHrs(min){
  if(!min) return '—';
  if(min<60) return min+' мин';
  const h=min/60;
  return (Math.round(h*10)/10).toLocaleString('ru-RU')+' ч';
}
function svcTimeText(s){
  const a=s.время_мин||0, b=svcTimeTo(s);
  if(!a) return '—';
  return b>a ? fmtHrs(a)+' – '+fmtHrs(b) : fmtHrs(a);
}
/* Факт по услуге из журнала работ — прайс показывает реальные цифры, а не гипотетические. */
function svcStats(s){
  const ws=DB.works.filter(w=>w.услуга_id===s.id);
  if(!ws.length) return null;
  const rev=ws.reduce((x,w)=>x+(w.цена||0),0);
  // маржа — только по работам с реальной себестоимостью (граница — DB._маржа_с, см. margCounted)
  const mw=ws.filter(margCounted);
  const mRev=mw.reduce((x,w)=>x+(w.цена||0),0);
  const cost=mw.reduce((x,w)=>x+(w.себестоимость||0),0);
  return {n:ws.length, rev, cost, avg:Math.round(rev/ws.length),
          mn:mw.length, mRev, marg:mRev-cost, margPct:mRev?Math.round((mRev-cost)/mRev*100):0,
          min:Math.min(...ws.map(w=>w.цена||0)), max:Math.max(...ws.map(w=>w.цена||0))};
}
function renderServices(){
  let h='';
  if(!DB.services.length) h += emptyBox('✂️','Нет услуг','');
  DB.services.forEach(s=>{
    const st=svcStats(s);
    const sub = st ? `${st.n} ${plural(st.n,'работа','работы','работ')} · ср. чек ${money(st.avg)}`
                   : (s.время_мин?svcTimeText(s):'ещё не проводилась');
    h += `<div class="card tap" onclick="svcSheet('${s.id}')">
      <div class="row between">
        <div class="row grow" style="gap:11px; min-width:0">
          ${svcCircle(s)}
          <div class="grow" style="min-width:0">
            <div class="title ell">${esc(s.название)}</div>
            <div class="sm muted ell" style="margin-top:2px">${sub}</div>
          </div>
        </div>
        <div style="text-align:right; flex:none; padding-left:8px">
          <div class="title mono" style="white-space:nowrap">${svcPriceText(s)}</div>
          ${st&&st.mn?`<div class="xs" style="color:${margLevel(st.marg,st.mRev).c}">маржа ${st.margPct}%</div>`
              :''}
        </div>
      </div>
    </div>`;
  });
  return h;
}
function svcSheet(id){
  const s=sById(id);
  const st=svcStats(s);
  openSheet(esc(s.название), `
    <div class="card">
      <div class="kv"><span class="k">Цена по прайсу</span><span class="v">${svcPriceText(s)}</span></div>
      <div class="kv"><span class="k">Время</span><span class="v">${svcTimeText(s)}</span></div>
      ${(()=>{ // в час: худший расклад (мин. цена за макс. время) — лучший (макс. цена за мин. время)
        if(!s.время_мин||!svcFrom(s)) return '';
        const lo=svcFrom(s)/(svcTimeTo(s)/60), hi=svcTo(s)/(s.время_мин/60);
        return `<div class="kv"><span class="k">Выходит в час</span><span class="v">${Math.round(hi)>Math.round(lo)?money(lo)+' – '+money(hi):money(hi)}/ч</span></div>`;
      })()}
      ${s.заметка?`<div class="sm muted" style="padding-top:8px">📌 ${esc(s.заметка)}</div>`:''}
    </div>
    ${(()=>{
      const нн=снимокНорм(нормыУслуги(s));
      if(!нн.length) return '';
      const итог=нн.reduce((x,n)=>x+нормаСумма(n),0);
      return `<div class="section-title"><span>Нормы расхода</span><span class="muted mono">${money(итог)}</span></div>
      <div class="card">${нн.map(n=>`<div class="kv"><span class="k">${esc(подписьСнимка(n))}${
        n.накидка?` <span class="xs">+${n.накидка}%</span>`:''}</span><span class="v">${money(нормаСумма(n))}</span></div>`).join('')}</div>`;
    })()}
    ${st?`<div class="section-title"><span>Факт по журналу</span></div>
    <div class="card">
      <div class="kv"><span class="k">Проведено работ</span><span class="v">${st.n}</span></div>
      <div class="kv"><span class="k">Средний чек</span><span class="v">${money(st.avg)}${st.max>st.min?` <span class="xs muted">(${money(st.min)}–${money(st.max)})</span>`:''}</span></div>
      <div class="kv"><span class="k">Всего выручки</span><span class="v">${money(st.rev)}</span></div>
      ${st.mn?`<div class="kv"><span class="k">Материалы съели</span><span class="v">${money(st.cost)}</span></div>
      <div class="kv"><span class="k">Заработано чистыми</span><span class="v" style="color:${margLevel(st.marg,st.mRev).c}">${money(st.marg)} · ${st.margPct}%</span></div>
      ${st.mn<st.n&&DB._маржа_с?`<div class="sm muted" style="padding-top:8px">Маржа — по ${st.mn} ${plural(st.mn,'работе','работам','работам')} с ${fmtDay(DB._маржа_с)}</div>`:''}`
      :DB._маржа_с?`<div class="sm muted" style="padding-top:8px">Маржа считается с ${fmtDay(DB._маржа_с)}</div>`:''}
    </div>`
    :`<div class="sm muted" style="margin:2px 2px 12px">Работ ещё не было</div>`}
    <button class="btn" onclick="closeSheet();newWork('${id}')">▶️ Провести работу</button>`,
    [`<button class="btn danger wauto" onclick="delService('${id}')">🗑</button>`,
     `<button class="btn ghost" onclick="editService('${id}')">✏️ Изменить</button>`]);
}
function delService(id){ confirmDo('Удалить услугу?', ()=>{
  DB.services=DB.services.filter(s=>s.id!==id); save(); closeSheet(); go('services'); toast('Удалено'); }); }
/* Форма услуги. Всё набранное — в _se, а не только в полях: из формы уходят в шторку выбора норм («＋ ещё»)
   и возвращаются — форма рисуется заново (drawService) с теми же названием, ценами, временем, примечанием,
   иконкой, нормами и галочкой общих. editService заводит _se из услуги, drawService только рисует. */
let _se=null;
function pickSeIcon(k){ _se.иконка=k; document.querySelectorAll('#seIcons .icpick').forEach(b=>b.classList.toggle('on', b.dataset.k===k)); }
/* Нормы расхода услуги: только свои выбранные строки (кол > 0) — название, бренд · цена, граммы, сумма, ✕;
   остальное — «＋ ещё», та же шторка выбора, что в работе. Общие («Мелочь») — отдельной галочкой. */
function setSeНорма(id, v){
  const кол=+v||0, i=_se.нормы.findIndex(o=>o.id===id);
  // минус остаётся в строке со статусом — сохранить не даст; 0 или пусто — строки нет
  if(кол!==0){ if(i>=0) _se.нормы[i].кол=кол; else _se.нормы.push({id, кол}); }
  else if(i>=0) _se.нормы.splice(i,1);
  drawSeНормы();
}
function drawSeНормы(){
  const box=document.getElementById('seНормы'); if(!box || !_se) return;
  const общие=(DB.нормы||[]).filter(n=>n.всем);
  const свои=_se.нормы.map(x=>({x, n:нById(x.id)})).filter(o=>o.n && !o.n.всем && o.x.кол!==0);
  let итог=свои.reduce((s,{x,n})=>s+нормаСумма({кол:Math.max(0,x.кол), цена:n.цена, накидка:n.накидка}),0);
  if(!_se.безОбщих) итог+=общие.reduce((s,n)=>s+нормаСумма({кол:1, цена:n.цена, накидка:n.накидка}),0);
  box.innerHTML = (свои.length ? свои.map(({x,n})=>`<div class="row" style="gap:9px;padding:6px 0">
      <div class="grow" style="min-width:0">
        <div class="sm" style="font-weight:600;overflow-wrap:anywhere">${esc(n.название)}</div>
        <div class="xs muted">${esc(подписьНормы(n))}${n.накидка?` · +${n.накидка}%`:''}</div>
      </div>
      ${n.ед==='раб'?'':`<label class="gram"><input type="number" inputmode="decimal" value="${x.кол}" aria-label="${ЕД[n.ед]}"
        style="width:64px;padding:9px 4px${x.кол<0?';border-color:var(--red)':''}" onchange="setSeНорма('${esc(n.id)}',this.value)"><span>${ЕД[n.ед]}</span></label>`}
      <span class="mono xs" style="flex:none;width:58px;text-align:right">${money(нормаСумма({кол:Math.max(0,x.кол),цена:n.цена,накидка:n.накидка}))}</span>
      <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="setSeНорма('${esc(n.id)}',0)" aria-label="Убрать строку">✕</span>
    </div>${x.кол<0?'<div class="fld-st" style="margin-top:0">не может быть меньше нуля</div>':''}`).join('')
    : '<div class="sm muted" style="padding:6px 0">Обычно ничего не уходит</div>')
    + `<button class="btn soft sm" style="margin:8px 0 6px" onclick="выборНорм(_se.нормы, drawService, 'услуга')">＋ ещё</button>`
    + (общие.length?`<div class="divider"></div>
      <label class="chk" style="margin-bottom:6px">
        <input type="checkbox" ${_se.безОбщих?'':'checked'} onchange="_se.безОбщих=!this.checked;drawSeНормы()">
        <span>${общие.map(n=>esc(n.название)+' — '+money(нормаСумма({кол:1,цена:n.цена,накидка:n.накидка}))).join(', ')}</span>
      </label>`:'');
  const t=document.getElementById('seНормыИтог'); if(t) t.textContent=money(итог);
}
/* послеРаботы — открыта из «＋ Работа» без услуг: после сохранения — мастер работы. Открыли иначе —
   флаг снят, чтобы брошенная тогда карточка не увела в работу позже. */
function editService(id, послеРаботы){
  if(typeof _работаПослеУслуги!=='undefined') _работаПослеУслуги=!!послеРаботы;
  const s = id?sById(id):{id:uid('s'), название:'', иконка:'капля', цена_от:2000, цена_до:0, время_мин:60};
  const ч=v=>v ? String(v) : '';
  _se={id:id||'', newId:s.id, название:s.название||'', иконка:SVC_ICONS[s.иконка]?s.иконка:'капля',
    цена:ч(svcFrom(s)), цена2:svcTo(s)>svcFrom(s) ? ч(svcTo(s)) : '',
    время:ч(s.время_мин), время2:svcTimeTo(s)>(s.время_мин||0) ? ч(svcTimeTo(s)) : '',
    заметка:s.заметка||'', нормы:(s.нормы||[]).map(x=>({id:x.id, кол:x.кол||0})), безОбщих:!!s.без_общих};
  drawService();
}
function drawService(){
  const ф=_se; if(!ф) return;
  const поле=(id, к, ph, доп)=>`<input id="${id}"${доп||''} value="${esc(ф[к])}" placeholder="${ph}" oninput="_se.${к}=this.value">`;
  openSheet(ф.id?'Изменить услугу':'Новая услуга', `
    <label class="fld"><span>Название</span>${поле('se_name','название','Окрашивание в один тон')}</label>
    <label class="fld"><span>Иконка</span>
      <div id="seIcons" class="icrow">${SVC_ICON_KEYS.map(k=>`<button type="button" class="icpick ${k===ф.иконка?'on':''}" data-k="${k}" onclick="pickSeIcon('${k}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SVC_ICONS[k]}</svg></button>`).join('')}</div>
    </label>
    <div class="fld-row">
      <label class="fld"><span>Цена от, ₽</span>${поле('se_price','цена','2500',' type="number" inputmode="numeric"')}</label>
      <label class="fld"><span>Цена до, ₽ <span class="xs muted">(не обяз.)</span></span>${поле('se_price2','цена2','—',' type="number" inputmode="numeric"')}</label>
    </div>
    <div class="fld-row">
      <label class="fld"><span>Время от, мин</span>${поле('se_time','время','90',' type="number" inputmode="numeric"')}</label>
      <label class="fld"><span>Время до, мин <span class="xs muted">(не обяз.)</span></span>${поле('se_time2','время2','—',' type="number" inputmode="numeric"')}</label>
    </div>
    <label class="fld"><span>Примечание <span class="xs muted">(не обяз.)</span></span>
      ${поле('se_note','заметка','доплата за густоту/длину до 5000 ₽')}</label>
    <div class="section-title"><span>Нормы расхода</span><span class="muted mono" id="seНормыИтог"></span></div>
    <div class="card" id="seНормы"></div>
  `, [`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`,
      `<button class="btn" onclick="saveService()">Сохранить</button>`]);
  drawSeНормы();
}
function saveService(){
  const ф=_se; if(!ф) return;
  const name=ф.название.trim(); if(!name) return toast('Введите название');
  // цены не меньше нуля, время больше нуля: «от −3000 ₽» сохранялось. Значения — из _se, статус — у поля
  let первое=null;
  [['se_price','цена'],['se_price2','цена2'],['se_time','время',true],['se_time2','время2',true]].forEach(([id, к, больше0])=>{
    const el=document.getElementById(id), t=ошибкаЧисла(ф[к], больше0);
    статусПоля(el, t); if(t && !первое) первое=el;
  });
  if(первое){ if(первое.scrollIntoView) первое.scrollIntoView({block:'center'}); return; }
  if(ф.нормы.some(x=>x.кол<0)) return drawSeНормы();
  let от=+ф.цена||0, до=+ф.цена2||0;
  if(до && до<от) [от,до]=[до,от];          // перепутали местами — сами поправим
  if(до===от) до=0;                          // одинаковые = фиксированная цена
  let тот=+ф.время||0, тдо=+ф.время2||0;
  if(тдо && тдо<тот) [тот,тдо]=[тдо,тот];
  if(тдо===тот) тдо=0;
  const obj={ id:ф.id||ф.newId, название:name, иконка:ф.иконка||'капля',
    цена_от:от, цена_до:до, время_мин:тот, время_до:тдо, заметка:ф.заметка.trim(),
    нормы:ф.нормы.filter(x=>x.кол>0 && нById(x.id)).map(x=>({id:x.id, кол:x.кол})), без_общих:ф.безОбщих };
  // Пока шторка была открыта, услугу могли удалить на другом устройстве (обмен заменил DB):
  // findIndex = −1, и запись уходила в DB.services[-1] — свойство массива, которого нет ни в списке,
  // ни в JSON. Возвращаем её в прайс с тем же id: правка важнее удаления — так же решает слияние
  // (sync.js, слитьСписок), и работы со ссылкой на этот id снова находят услугу.
  const i=ф.id ? DB.services.findIndex(s=>s.id===ф.id) : -1;
  if(i>=0) DB.services[i]=obj; else DB.services.push(obj);
  _se=null;
  // «＋ Работа» без услуг привела сюда — после сохранения сразу в мастер работы с этой услугой
  if(typeof _работаПослеУслуги!=='undefined' && _работаПослеУслуги){
    _работаПослеУслуги=false; save(); go('works'); return newWork(obj.id);
  }
  save(); closeSheet(); go('services'); toast('Сохранено');
}
