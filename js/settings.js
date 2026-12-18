/* ==================== ЦЕХ «НАСТРОЙКИ» ====================
   Экран настроек (группы строк, шторки сервера и копий) и справочник норм расхода.
   Подробно: docs/workshops/settings.md */

function resetData(){
  // с сервером стирается не только он: другие подключённые устройства при следующем обмене тоже станут пустыми
  confirmDo('Удалить ВСЕ данные учёта?'+(syncCfg()?' На сервере они тоже будут стёрты, и другие подключённые устройства станут пустыми при следующем обмене.':'')+' Отменить нельзя — только восстановить из копии.', ()=>{
    убратьЧерновикРаботы(); DB=seed(); syncReplaceNext(); save(); go('stock'); toast('Все данные удалены'); }, 'Удалить всё');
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
      ${строкаНастроек('care','Нормы расхода', нн+' '+plural(нн,'строка','строки','строк'), 'нормыОткрыть()')}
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

/* ==================== СПРАВОЧНИК НОРМ ====================
   Строки по группам (группыНорм): шампуней у мастера бывает два десятка, списком подряд их не найти.
   Группы свёрнуты, заголовок раскрывает; единственная группа раскрыта сразу (группыРаскрытьСразу).
   Какие раскрыты — помним, пока открыт справочник (форма строки и «Назад» не сбрасывают; не в базе: это
   вид, а не данные); новое открытие из Настроек — с начала. После сохранения строки её группа раскрыта —
   видно, куда она легла. */
let _нормыОткрыты=new Set();
function нормыОткрыть(){
  _нормыОткрыты=new Set(группыРаскрытьСразу(группыНорм(DB.нормы||[])));
  нормыSheet();
}
function нормыГруппа(г){ if(_нормыОткрыты.has(г)) _нормыОткрыты.delete(г); else _нормыОткрыты.add(г); наМесте(нормыSheet); }
/* Заголовок свёрнутой группы: «ШАМПУНИ … 8 ›»; справа — что угодно (в выборе — «1 в работе · 8»). Правая часть —
   строчными: в розовом заголовок раздела набран прописными, и «1 В РАБОТЕ» кричало бы. */
function заголовокГруппыНорм(г, справа, открыта, onclick){
  return `<div class="section-title grp-t" role="button" aria-expanded="${открыта}" data-g="${esc(г)}" onclick="${onclick}">`+
    `<span>${esc(г)}</span><span class="muted" style="text-transform:none;letter-spacing:0;white-space:nowrap">${справа} <span style="display:inline-block;transition:transform .15s;transform:rotate(${открыта?90:0}deg)">›</span></span></div>`;
}
function нормыSheet(){
  const rows=группыНорм(DB.нормы||[]).map(([г, список])=>{
    const открыта=_нормыОткрыты.has(г);
    return заголовокГруппыНорм(г, список.length, открыта, 'нормыГруппа(this.dataset.g)')+
      (открыта ? `<div class="card">${список.map(n=>`<div class="orow" style="cursor:pointer" onclick="editНорма('${esc(n.id)}')">
        <div class="nm">
          <div>${esc(n.название)}${n.всем?' <span class="badge" style="padding:1px 7px">во все</span>':''}</div>
          <div class="muted">${n.бренд?esc(n.бренд):(n.ед==='раб'?'за работу':n.ед==='шт'?'за штуку':'за грамм')}${
            n.накидка?` · +${n.накидка}%`:''}${n.заметка?' · '+esc(n.заметка):''}</div>
        </div>
        <b class="mono" style="flex:none;padding-left:8px;white-space:nowrap;font-weight:600">${n.ед==='раб'?money(n.цена):esc(ценаНормы(n))}</b>
      </div>`).join('')}</div>` : '');
  }).join('');
  openSheet('Нормы расхода', `
    ${rows||'<div class="sm muted" style="margin-bottom:8px">Пока пусто.</div>'}
    <button class="btn soft" style="margin-top:14px" onclick="editНорма('')">＋ Добавить строку</button>`,
    [`<button class="btn ghost" onclick="closeSheet()">Закрыть</button>`]);
}
/* Форма строки. Введённое живёт в _нр, а не только в полях: переключение «граммами / штуками / за работу»
   перерисовывает блок полей единицы, и набранное в других полях не теряется. Цена одна — за единицу
   (за грамм, за штуку, сумма за работу): в расчётах участвует только она, упаковки в строке нет — цену
   грамма мастер считает сама один раз. Погрешность — только «за работу». */
let _нр=null;
function editНорма(id){
  const n = id ? (нById(id)||{}) : {};
  const ед = ЕД[n.ед] ? n.ед : 'г';
  const пусто=v=>v==null ? '' : String(v);
  _нр={id:id||'', название:n.название||'', бренд:n.бренд||'', группа:n.группа||'', ед,
       цена:пусто(n.цена),
       накидка:n.накидка ? String(n.накидка) : '', заметка:n.заметка||'', всем:!!n.всем};
  const группы=группыНорм(DB.нормы||[]).map(([г])=>г).filter(г=>г!==НОРМЫ_БЕЗ_ГРУППЫ);
  const плашки=группы.map(x=>`<button type="button" class="${x.toLowerCase()===_нр.группа.trim().toLowerCase()?'on':''}" onclick="нрПлашка(this.textContent)">${esc(x)}</button>`).join('');
  openSheet(id?'Изменить строку':'Новая строка', `
    <label class="fld"><span>Название</span><input id="nr_name" value="${esc(_нр.название)}" placeholder="Шампунь Classic"
      autocomplete="off" spellcheck="false" data-sug="продукт" data-brand="nr_brand" data-own="нормы"
      oninput="_нр.название=this.value;статусПоля(this,'');показатьПодсказки(this)" onfocus="показатьПодсказки(this)" onblur="скрытьПодсказки(this)"><span class="sug bchips" onmousedown="event.preventDefault()"></span></label>
    <label class="fld"><span>Бренд <span class="xs muted">(не обяз.)</span></span><input id="nr_brand" value="${esc(_нр.бренд)}" placeholder="Keune"
      autocomplete="off" spellcheck="false" data-sug="бренд" data-own="нормы" oninput="_нр.бренд=this.value;статусПоля(this,'');показатьПодсказки(this)" onchange="_нр.бренд=this.value"
      onfocus="показатьПодсказки(this)" onblur="скрытьПодсказки(this)"><span class="sug bchips" onmousedown="event.preventDefault()"></span></label>
    <label class="fld"><span>Группа</span><input id="nr_group" value="${esc(_нр.группа)}" placeholder="Шампуни"
      oninput="_нр.группа=this.value;нрПлашкиВвод()"></label>
    ${группы.length?`<div class="bchips" id="nr_gchips" style="margin:-6px 0 14px">${плашки}</div>`:''}
    <label class="fld"><span>Считаем</span>
      <div class="bchips" id="nr_seg">${[['г','граммами'],['шт','штуками'],['раб','за работу']].map(([k,t])=>
        `<button type="button" data-ed="${k}" class="${ед===k?'on':''}" onclick="нрЕд('${k}')">${t}</button>`).join('')}</div></label>
    <div id="nr_fields">${нрПоляЕд()}</div>
    <label class="fld"><span>Заметка <span class="xs muted">(не обяз.)</span></span>
      <input id="nr_note" value="${esc(_нр.заметка)}" placeholder="что входит в строку" oninput="_нр.заметка=this.value"></label>
    <label class="chk" style="margin-bottom:6px">
      <input id="nr_all" type="checkbox" ${_нр.всем?'checked':''} onchange="_нр.всем=this.checked">
      <span>Во все работы</span>
    </label>`,
    [ id?`<button class="btn danger wauto" onclick="delНорма('${esc(id)}')" aria-label="Удалить строку">🗑</button>`:`<button class="btn ghost" onclick="нормыSheet()">Назад</button>`,
      `<button class="btn" onclick="saveНорма()">Сохранить</button>`]);
}
/* Плашка группы: нажатие подставляет в поле, ввод подсвечивает совпавшую. У бренда — всплывающие подсказки, те же,
   что в карточке материала (показатьПодсказки): «эст» → Estel. */
function нрПлашка(текст){
  const el=document.getElementById('nr_group');
  _нр.группа=текст; if(el) el.value=текст;
  нрПлашкиВвод();
}
function нрПлашкиВвод(){
  const v=String(_нр.группа||'').trim().toLowerCase();
  document.querySelectorAll('#nr_gchips button').forEach(b=>b.classList.toggle('on', b.textContent.trim().toLowerCase()===v));
}
/* Выбрали продукт из подсказок: группа — по виду, саше — штуками. Уже вписанное не трогаем. */
function нрПродукт(п){
  if(!_нр.группа.trim()) нрПлашка(ГРУППА_ВИДА[п.вид]||'');
  if(п.вид==='саше' && !String(_нр.цена).trim()) нрЕд('шт');
}
function нрЕд(ед){
  _нр.ед=ед;
  document.querySelectorAll('#nr_seg button').forEach(b=>b.classList.toggle('on', b.dataset.ed===ед));
  const box=document.getElementById('nr_fields'); if(box) box.innerHTML=нрПоляЕд();
}
function нрПоляЕд(){
  const поле=(id, к, подпись, ph, im, доп)=>`<label class="fld"><span>${подпись}</span><input id="${id}" type="number" inputmode="${im}"${доп||''} value="${esc(_нр[к])}" placeholder="${ph}"
    oninput="_нр.${к}=this.value;статусПоля(this,'')"></label>`;
  // цена грамма — с копейками (у Вари шампунь 1,63 ₽/г)
  if(_нр.ед==='г') return поле('nr_price','цена','Цена за грамм, ₽','1,63','decimal',' step="0.01"');
  if(_нр.ед==='шт') return поле('nr_price','цена','Цена за штуку, ₽','14','decimal');
  return `<div class="fld-row">${поле('nr_price','цена','Сумма за работу, ₽','160','decimal')}${поле('nr_nak','накидка','Погрешность, %','0','numeric')}</div>`;
}
/* Проверка — статусом под полем, все сразу, первое — в поле зрения. Пустая цена или ноль — «введите…»:
   строка нормы без цены ничего не добавляет к себестоимости, это всегда ошибка. */
function saveНорма(){
  const ф=_нр; if(!ф) return;
  // бренд и продукт — как на упаковке: «олаплекс 1» → No.1 Bond Multiplier · Olaplex
  ф.бренд=брендКакНаУпаковке(ф.бренд, DB.materials, (DB.нормы||[]).filter(x=>x.id!==ф.id).map(x=>x.бренд));
  const к=продуктПоНазванию(ф.название, ф.бренд);
  if(к){ ф.название=имяПродукта(к.п); ф.бренд=ф.бренд||к.бренд; if(!ф.группа.trim()) ф.группа=ГРУППА_ВИДА[к.п.вид]; }
  const ош=[];   // [id поля, текст]
  if(!ф.название.trim()) ош.push(['nr_name','введите название']);
  if(брендКириллицей(ф.бренд)) ош.push(['nr_brand',БРЕНД_ЛАТИНИЦЕЙ]);
  const число=(id, v, пусто)=>{ const t=ошибкаЧисла(v); if(t) ош.push([id,t]); else if(!(+v>0)) ош.push([id,пусто]); };
  число('nr_price', ф.цена, {г:'введите цену за грамм', шт:'введите цену за штуку', раб:'введите сумму за работу'}[ф.ед]);
  if(ф.ед==='раб'){ const t=ошибкаЧисла(ф.накидка); if(t) ош.push(['nr_nak',t]); }
  if(ош.length){
    ош.forEach(([id,t])=>статусПоля(document.getElementById(id), t));
    const el=document.getElementById(ош[0][0]); if(el && el.scrollIntoView) el.scrollIntoView({block:'center'});
    return;
  }
  if(!DB.нормы) DB.нормы=[];
  const i=ф.id ? DB.нормы.findIndex(x=>x.id===ф.id) : -1;
  // объект — заново по полям, а не {...было, ...новое}: прежние поля строки (цена_уп и г_уп тестовых баз
  // задания 31) не переносятся
  const n={ id:i>=0 ? DB.нормы[i].id : uid('n'), название:ф.название.trim(), ед:ф.ед, цена:+ф.цена,
            накидка:ф.ед==='раб' ? (+ф.накидка||0) : 0, заметка:ф.заметка.trim(), всем:ф.всем };
  // пустые бренд и группа — без поля, как у строк, заведённых до них. Написание группы — как у других
  // строк («прочее» → «Прочее»), бренда — как на упаковке (брендКакНаУпаковке); сама строка не в счёт — так ей можно
  // поправить регистр.
  const другие=DB.нормы.filter((x,j)=>j!==i);
  const бренд=ф.бренд;   // уже как на упаковке — см. выше
  const группа=написаниеКакЗаведено(ф.группа, [...группыНорм(другие).map(([г])=>г), НОРМЫ_БЕЗ_ГРУППЫ]);
  if(бренд) n.бренд=бренд;
  if(группа) n.группа=группа;
  if(i>=0) DB.нормы[i]=n; else DB.нормы.push(n);
  _нормыОткрыты.add(группа||НОРМЫ_БЕЗ_ГРУППЫ);
  _нр=null;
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
