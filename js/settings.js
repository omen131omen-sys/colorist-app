/* ==================== ЦЕХ «НАСТРОЙКИ» ====================
   Экран настроек (группы строк, шторки сервера и копий) и справочник норм расхода.
   Подробно: docs/workshops/settings.md */

function resetData(){
  // с сервером стирается не только он: другие подключённые устройства при следующем обмене тоже станут пустыми
  confirmDo('Удалить ВСЕ данные учёта?'+(syncCfg()?' На сервере они тоже будут стёрты, и другие подключённые устройства станут пустыми при следующем обмене.':'')+' Отменить нельзя — только восстановить из копии.', ()=>{
    DB=seed(); syncReplaceNext(); save(); go('stock'); toast('Все данные удалены'); }, 'Удалить всё');
}

/* ==================== НАСТРОЙКИ ====================
   Как настройки iPhone: три группы строк, справа — значение. Действия — в шторках,
   на экране только то, что нужно увидеть с одного взгляда. */
function строкаНастроек(ик, назв, знач, onclick, cls){
  return `<button class="srow${cls?' '+cls:''}" onclick="${onclick}"><span class="gico">${ИК[ик]}</span>`+
    `<span class="t">${назв}</span>${знач!=null?`<span class="v">${знач}</span>`:''}${cls?'':'<span class="chev">›</span>'}</button>`;
}
function renderSettings(){
  const пп=DB.поставщики||[], нн=(DB.нормы||[]).length;
  return `<div class="sgroup">
      ${строкаНастроек('theme','Оформление', ОФОРМЛЕНИЯ[оформление()], 'оформлениеSheet()')}
      ${строкаНастроек('order','Поставщики', пп.length?esc(пп.map(p=>p.название).join(', ')):'нет', 'поставщикиSheet()')}
      ${строкаНастроек('care','Нормы расхода', нн+' '+plural(нн,'строка','строки','строк'), 'нормыSheet()')}
      ${строкаНастроек('dict','Словарь', словарьКратко(), 'словарьSheet()')}
      ${строкаНастроек('mic','Тест голоса', null, "location.href='voice-test.html'")}
    </div>
    <div class="sgroup">
      ${строкаНастроек('cloud','Сервер', syncStatusShort(), 'серверSheet()')}
      ${строкаНастроек('archive','Резервная копия', backupShort(), 'копияSheet()')}
    </div>
    <div class="sgroup">${строкаНастроек('trash','Удалить все данные', null, 'resetData()', 'danger')}</div>
    <div class="sver" onclick="размерыЭкрана()">Сборка ${APP_BUILD}</div>
    <input id="backupFile" type="file" accept=".json,application/json" style="display:none" onchange="importBackup(this)">`;
}
function серверSheet(){
  const c=syncCfg();
  if(c&&c.url) openSheet('Сервер', `<div class="card">
      <div class="kv"><span class="k">Адрес</span><span class="v">${esc(c.url)}</span></div>
      <div class="kv"><span class="k">Обмен</span><span class="v">${syncStatusShort()}</span></div></div>`,
    [`<button class="btn ghost" onclick="closeSheet();disconnectSync()">Отключить</button>`,
     `<button class="btn" onclick="pushSync().then(ok=>{toast(ok?'Синхронизировано ✓':'Ошибка: '+(_sync.err||'нет связи'));серверSheet();})">Синхронизировать</button>`]);
  else openSheet('Сервер', `
      <label class="fld"><span>Адрес сервера</span><input id="sy_url" placeholder="https://…sslip.io" autocapitalize="off" autocomplete="off"></label>
      <label class="fld"><span>Ключ</span><input id="sy_key" autocapitalize="off" autocomplete="off"></label>`,
    [`<button class="btn ghost" onclick="closeSheet()">Отмена</button>`,
     `<button class="btn" onclick="connectSync().then(()=>{ if(syncCfg()) closeSheet(); })">Подключить</button>`]);
}
function копияSheet(){
  openSheet('Резервная копия', `<div class="card">
      <div class="kv"><span class="k">Последняя</span><span class="v">${backupShort()}</span></div></div>
    <div class="fld-row">
      <button class="btn soft" onclick="closeSheet();shareBackup()">Отправить</button>
      <button class="btn soft" onclick="closeSheet();downloadBackup()">Скачать</button>
    </div>`,
    [`<button class="btn ghost" onclick="closeSheet();document.getElementById('backupFile').click()">Восстановить из копии</button>`]);
}

/* ==================== СЛОВАРЬ МАСТЕРА ====================
   Её сокращения в формулах: «Ш» — шампунь, «BBS18» — Blond Bar BBC18, «синий» — пигмент Ollin. Разбор формулы
   (matchMaterial) по слову находит материал. Строка — «слово → материал · тип», крестик удаляет сразу: это не
   деньги, слово можно записать снова. Слово, которое уже что-то значит, перезаписывается только после вопроса. */
function словарьКратко(){ const n=(DB.словарь||[]).length; return n ? n+' '+plural(n,'слово','слова','слов') : 'нет'; }
let _слЧерн={слово:'', материал_id:null};
function словарьSheet(){
  const строки=(DB.словарь||[]).map(з=>{
    const m=mById(з.материал_id);
    return `<div class="step-card row" style="gap:10px;padding:9px 11px;margin-bottom:8px">
      <div class="grow" style="min-width:0"><span class="mono">${esc(з.слово)}</span> → ${m?`${esc(подписьВыбора(m))} <span class="muted">· ${esc(TYPE[m.тип]||m.тип)}</span>`:'<span class="muted">материал удалён</span>'}</div>
      <span class="iconbtn" style="flex:none;width:28px;height:28px" onclick="удалитьСлово('${esc(з.id)}')" aria-label="Убрать слово">✕</span></div>`;
  }).join('');
  openSheet('Словарь', `
    ${строки||'<div class="sm muted" style="margin-bottom:10px">Пока пусто.</div>'}
    <div class="section-title"><span>Новое слово</span></div>
    <label class="fld"><span>Слово</span><input id="sl_word" value="${esc(_слЧерн.слово)}" placeholder="Ш" autocapitalize="off" autocomplete="off" spellcheck="false"
      oninput="_слЧерн.слово=this.value;статусПоля(this,'')"></label>
    <label class="fld" id="sl_matFld"><span>Материал</span>
      ${выборМатериала(_слЧерн.материал_id, null, "_слЧерн.материал_id=this.value||null;словарьSheet()")}</label>
    <button class="btn soft" onclick="добавитьСловоИзФормы()">Добавить</button>`,
    [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}
/* Записать слово: {ок, было} — было: материал, который слово значило до этого (перезапись). Без DOM: так же пишет
   кнопка «Запомнить» под строкой формулы. */
function записатьСлово(слово, материал_id){
  const с=словоСловаря(слово);
  if(!с || !/[a-zа-я]/.test(с) || !mById(материал_id)) return {ок:false};
  if(!Array.isArray(DB.словарь)) DB.словарь=[];
  const есть=DB.словарь.find(з=>з.слово===с);
  if(есть){ const было=есть.материал_id; есть.материал_id=материал_id; save(); _словарьНаЭкране(); return {ок:true, было}; }
  DB.словарь.push({id:uid('d'), слово:с, материал_id}); save(); _словарьНаЭкране();
  return {ок:true, было:null};
}
/* Строка «Словарь · N слов» в Настройках под шторкой — свежая (шторку закрывают и жестом «назад»). */
function _словарьНаЭкране(){ if(typeof TAB!=='undefined' && TAB==='settings') go('settings'); }
function добавитьСловоИзФормы(){
  const поле=document.getElementById('sl_word'), с=словоСловаря(поле.value);
  if(!с || !/[a-zа-я]/.test(с)) return статусПоля(поле, 'введите слово');
  const m=mById(_слЧерн.материал_id);
  if(!m) return статусПоля(document.getElementById('sl_matFld').querySelector('.pick'), 'выберите материал');
  const есть=(DB.словарь||[]).find(з=>з.слово===с), былой=есть && mById(есть.материал_id);
  const записать=()=>{ записатьСлово(с, m.id); _слЧерн={слово:'', материал_id:null}; словарьSheet(); toast('Слово записано'); };
  if(есть && есть.материал_id===m.id) return toast('Это слово уже записано');
  if(есть && былой) return confirmDo(`«${с}» уже значит «${подписьВыбора(былой)}». Заменить на «${подписьВыбора(m)}»?`, записать, 'Заменить');
  записать();
}
function удалитьСлово(id){ DB.словарь=(DB.словарь||[]).filter(з=>з.id!==id); save(); _словарьНаЭкране(); словарьSheet(); }

/* ==================== СПРАВОЧНИК НОРМ ==================== */
function нормыSheet(){
  const rows=(DB.нормы||[]).map(n=>`<div class="card tap" onclick="editНорма('${n.id}')">
    <div class="row between">
      <div class="grow" style="min-width:0">
        <div class="title ell">${esc(n.название)}${n.всем?' <span class="badge" style="padding:1px 7px">во все</span>':''}</div>
        <div class="sm muted ell">${n.ед==='раб'?'фикс. сумма за работу':'цена за '+ЕД[n.ед]}${
          n.накидка?` · +${n.накидка}% погрешность`:''}${n.заметка?' · '+esc(n.заметка):''}</div>
      </div>
      <div class="title mono" style="flex:none;padding-left:8px">${n.ед==='раб'?money(n.цена):money1(n.цена)}</div>
    </div></div>`).join('');
  openSheet('Нормы расхода', `
    ${rows||'<div class="sm muted" style="margin-bottom:8px">Пока пусто.</div>'}
    <button class="btn soft" onclick="editНорма('')">＋ Добавить строку</button>`,
    [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}
function editНорма(id){
  const n = id ? (нById(id)||{}) : {название:'', ед:'г', цена:'', накидка:0, всем:false, заметка:''};
  openSheet(id?'Изменить норму':'Новая норма', `
    <label class="fld"><span>Название</span><input id="nr_name" value="${esc(n.название||'')}" placeholder="Шампунь"></label>
    <div class="fld-row">
      <label class="fld"><span>Единица</span><select id="nr_ed">
        ${Object.keys(ЕД).map(k=>`<option value="${k}" ${n.ед===k?'selected':''}>${ЕД[k]}</option>`).join('')}
      </select></label>
      <label class="fld"><span>Цена, ₽</span><input id="nr_price" type="number" inputmode="decimal" step="0.01" value="${n.цена===''?'':n.цена}" placeholder="1.63"></label>
    </div>
    <label class="fld"><span>Погрешность, %</span><input id="nr_nak" type="number" inputmode="numeric" value="${n.накидка||0}" placeholder="0"></label>
    <label class="fld"><span>Заметка <span class="xs muted">(не обяз.)</span></span>
      <input id="nr_note" value="${esc(n.заметка||'')}" placeholder="что входит в строку"></label>
    <label class="chk" style="margin-bottom:6px">
      <input id="nr_all" type="checkbox" ${n.всем?'checked':''}>
      <span>Во все услуги</span>
    </label>`,
    [ id?`<button class="btn danger wauto" onclick="delНорма('${id}')">🗑</button>`:`<button class="btn ghost" onclick="нормыSheet()">Назад</button>`,
      `<button class="btn" onclick="saveНорма('${id||''}')">Сохранить</button>`]);
}
function saveНорма(id){
  const g=x=>document.getElementById(x).value;
  const name=g('nr_name').trim(); if(!name) return toast('Введите название');
  if(!числаВПорядке([['nr_price'],['nr_nak']])) return;
  const obj={ название:name, ед:g('nr_ed'), цена:+g('nr_price')||0, накидка:+g('nr_nak')||0,
              заметка:g('nr_note').trim(), всем:document.getElementById('nr_all').checked };
  if(!DB.нормы) DB.нормы=[];
  if(id){ const i=DB.нормы.findIndex(x=>x.id===id); if(i>=0) DB.нормы[i]={...DB.нормы[i], ...obj}; }
  else DB.нормы.push({id:uid('n'), ...obj});
  save(); нормыSheet(); toast('Сохранено');
}
/* Удаление нормы чистит ссылки в услугах. Работы не трогаем: у них снимок с ценой,
   он и должен пережить справочник — иначе поедет маржа за прошлые месяцы. */
function delНорма(id){
  const исп=(DB.services||[]).filter(s=>(s.нормы||[]).some(x=>x.id===id)).length;
  confirmDo('Удалить строку из справочника?'+(исп?` Она используется в ${исп} ${plural(исп,'услуге','услугах','услугах')} — оттуда тоже уберётся. Проведённые работы не изменятся.`:''), ()=>{
    DB.нормы=(DB.нормы||[]).filter(n=>n.id!==id);
    (DB.services||[]).forEach(s=>{ if(s.нормы) s.нормы=s.нормы.filter(x=>x.id!==id); });
    save(); нормыSheet(); toast('Удалено');
  });
}
