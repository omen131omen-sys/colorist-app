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

/* ==================== СПРАВОЧНИК НОРМ ====================
   Строки по группам (группыНорм): шампуней у мастера бывает два десятка, списком подряд их не найти.
   Группы свёрнуты, заголовок раскрывает; какие раскрыты — помним, пока открыто приложение (не в базе:
   это вид, а не данные). После сохранения строки её группа раскрыта — видно, куда она легла. */
let _нормыОткрыты=new Set();
function нормыГруппа(г){ if(_нормыОткрыты.has(г)) _нормыОткрыты.delete(г); else _нормыОткрыты.add(г); наМесте(нормыSheet); }
/* Заголовок свёрнутой группы: «ШАМПУНИ … 8 ›»; справа — что угодно (в выборе — «1 в работе · 8»). Правая часть —
   строчными: в розовом заголовок раздела набран прописными, и «1 В РАБОТЕ» кричало бы. */
function заголовокГруппыНорм(г, справа, открыта, onclick){
  return `<div class="section-title" role="button" aria-expanded="${открыта}" data-g="${esc(г)}" onclick="${onclick}" style="cursor:pointer;-webkit-user-select:none;user-select:none">`+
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
   перерисовывает блок полей единицы, и набранное в других полях не теряется. У «граммами» цена — упаковкой
   и граммами в ней, цена за грамм считается на месте; у «штуками» и «за работу» — одна цена (общая:
   сумма, набранная штуками, остаётся при переходе на «за работу»); погрешность — только «за работу». */
let _нр=null;
function editНорма(id){
  const n = id ? (нById(id)||{}) : {};
  const ед = ЕД[n.ед] ? n.ед : 'г';
  const пусто=v=>v==null ? '' : String(v);
  _нр={id:id||'', название:n.название||'', бренд:n.бренд||'', группа:n.группа||'', ед,
       цена_уп:пусто(n.цена_уп), г_уп:пусто(n.г_уп), цена:ед==='г' ? '' : пусто(n.цена),
       накидка:n.накидка ? String(n.накидка) : '', заметка:n.заметка||'', всем:!!n.всем};
  const бренды=[...new Set((DB.нормы||[]).map(x=>String(x.бренд||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
  const группы=группыНорм(DB.нормы||[]).map(([г])=>г).filter(г=>г!==НОРМЫ_БЕЗ_ГРУППЫ);
  const плашки=(список, тек, куда)=>список.map(x=>`<button type="button" class="${x.toLowerCase()===тек.trim().toLowerCase()?'on':''}" onclick="нрПлашка('${куда}', this.textContent)">${esc(x)}</button>`).join('');
  openSheet(id?'Изменить строку':'Новая строка', `
    <label class="fld"><span>Название</span><input id="nr_name" value="${esc(_нр.название)}" placeholder="Шампунь Classic"
      oninput="_нр.название=this.value;статусПоля(this,'')"></label>
    <label class="fld"><span>Бренд <span class="xs muted">(не обяз.)</span></span><input id="nr_brand" value="${esc(_нр.бренд)}" placeholder="Sorbet Lab"
      oninput="_нр.бренд=this.value;нрПлашкиВвод('бренд')"></label>
    ${бренды.length?`<div class="bchips" id="nr_bchips" style="margin:-6px 0 14px">${плашки(бренды, _нр.бренд, 'бренд')}</div>`:''}
    <label class="fld"><span>Группа</span><input id="nr_group" value="${esc(_нр.группа)}" placeholder="Шампуни"
      oninput="_нр.группа=this.value;нрПлашкиВвод('группа')"></label>
    ${группы.length?`<div class="bchips" id="nr_gchips" style="margin:-6px 0 14px">${плашки(группы, _нр.группа, 'группа')}</div>`:''}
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
/* Плашка бренда или группы: нажатие подставляет в поле, ввод подсвечивает совпавшую. */
const _НР_ПОЛЕ={бренд:['nr_brand','nr_bchips'], группа:['nr_group','nr_gchips']};
function нрПлашка(куда, текст){
  const [поле]=_НР_ПОЛЕ[куда], el=document.getElementById(поле);
  _нр[куда]=текст; if(el) el.value=текст;
  нрПлашкиВвод(куда);
}
function нрПлашкиВвод(куда){
  const v=String(_нр[куда]||'').trim().toLowerCase();
  document.querySelectorAll('#'+_НР_ПОЛЕ[куда][1]+' button').forEach(b=>b.classList.toggle('on', b.textContent.trim().toLowerCase()===v));
}
function нрЕд(ед){
  _нр.ед=ед;
  document.querySelectorAll('#nr_seg button').forEach(b=>b.classList.toggle('on', b.dataset.ed===ед));
  const box=document.getElementById('nr_fields'); if(box) box.innerHTML=нрПоляЕд();
}
function нрПоляЕд(){
  const поле=(id, к, подпись, ph, im)=>`<label class="fld"><span>${подпись}</span><input id="${id}" type="number" inputmode="${im}" value="${esc(_нр[к])}" placeholder="${ph}"
    oninput="_нр.${к}=this.value;статусПоля(this,'');нрЦенаГ()"></label>`;
  if(_нр.ед==='г') return `
    <div class="fld-row">${поле('nr_pack','цена_уп','Цена упаковки, ₽','4200','decimal')}${поле('nr_g','г_уп','В упаковке, г','1000','decimal')}</div>
    <div class="row between" style="margin:-6px 4px 14px"><span class="sm muted">Цена за грамм</span><b class="mono" id="nr_calc">${нрЦенаГТекст()}</b></div>`;
  if(_нр.ед==='шт') return поле('nr_price','цена','Цена за штуку, ₽','14','decimal');
  return `<div class="fld-row">${поле('nr_price','цена','Сумма за работу, ₽','160','decimal')}${поле('nr_nak','накидка','Погрешность, %','0','numeric')}</div>`;
}
function нрЦенаГТекст(){ const ц=ценаИзУпаковки(_нр.цена_уп, _нр.г_уп); return ц==null ? '—' : рубКоп(ц); }
function нрЦенаГ(){ const el=document.getElementById('nr_calc'); if(el) el.textContent=нрЦенаГТекст(); }
/* Проверка — статусом под полем, все сразу, первое — в поле зрения. Пустая цена или ноль — «введите…»:
   строка нормы без цены ничего не добавляет к себестоимости, это всегда ошибка. */
function saveНорма(){
  const ф=_нр; if(!ф) return;
  const ош=[];   // [id поля, текст]
  if(!ф.название.trim()) ош.push(['nr_name','введите название']);
  const число=(id, v, пусто)=>{ const t=ошибкаЧисла(v); if(t) ош.push([id,t]); else if(!(+v>0)) ош.push([id,пусто]); };
  if(ф.ед==='г'){ число('nr_pack', ф.цена_уп, 'введите цену упаковки'); число('nr_g', ф.г_уп, 'введите граммы в упаковке'); }
  else число('nr_price', ф.цена, ф.ед==='шт' ? 'введите цену за штуку' : 'введите сумму за работу');
  if(ф.ед==='раб'){ const t=ошибкаЧисла(ф.накидка); if(t) ош.push(['nr_nak',t]); }
  if(ош.length){
    ош.forEach(([id,t])=>статусПоля(document.getElementById(id), t));
    const el=document.getElementById(ош[0][0]); if(el && el.scrollIntoView) el.scrollIntoView({block:'center'});
    return;
  }
  const obj={ название:ф.название.trim(), ед:ф.ед, заметка:ф.заметка.trim(), всем:ф.всем };
  if(ф.ед==='г'){ obj.цена_уп=+ф.цена_уп; obj.г_уп=+ф.г_уп; obj.цена=ценаИзУпаковки(ф.цена_уп, ф.г_уп); obj.накидка=0; }
  else { obj.цена=+ф.цена; obj.накидка=ф.ед==='раб' ? (+ф.накидка||0) : 0; }
  if(!DB.нормы) DB.нормы=[];
  const i=ф.id ? DB.нормы.findIndex(x=>x.id===ф.id) : -1;
  const n = i>=0 ? {...DB.нормы[i], ...obj} : {id:uid('n'), ...obj};
  // пустые бренд и группа — без поля, как у строк, заведённых до них; упаковка — только у граммов
  const бренд=ф.бренд.trim(), группа=ф.группа.trim();
  if(бренд) n.бренд=бренд; else delete n.бренд;
  if(группа) n.группа=группа; else delete n.группа;
  if(ф.ед!=='г'){ delete n.цена_уп; delete n.г_уп; }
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
