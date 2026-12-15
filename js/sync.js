/* ==================== ЦЕХ «СИНХРОНИЗАЦИЯ И КОПИИ» ====================
   Обмен всей базой с сервером (PUT/GET /data, ключ X-Key) со слиянием по записям,
   и резервные копии файлом. Подробно: docs/workshops/sync.md */

/* ==================== СЛИЯНИЕ ====================
   Раньше побеждала база с более свежим _updatedAt — целиком. Планшет со старыми данными,
   поправленный без сети, затирал всё, что внесли с телефона. Теперь трёхстороннее слияние:
   base — последняя версия, о которой договорились с сервером; сравнивая с ней, видно,
   кто что менял. Менял один — берём его. Менялись оба — сливаем по id, поле за полем
   (кроме работ — см. SYNC_WHOLE). */
const SYNC_LISTS=['materials','services','works','purchases','expenses','equipment','нормы','поставщики','словарь'];
/* Работа — неделимая запись: цена, граммы, себестоимость и маржа считаются вместе. Поле за полем
   из двух версий выходила работа, которой не было ни там, ни там (цена отсюда, себестоимость
   оттуда, маржа ни от той, ни от другой). Поэтому при правке с обеих сторон берём одну целиком. */
const SYNC_WHOLE=['works'];
// Остатки меняются с обеих сторон одновременно (тут списали, там пришло) — складываем разницу.
const SYNC_COUNTERS=['остаток_г'];
const _same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
/* Одна запись. Без общей версии (обе стороны впервые) решает, чья база свежее. */
function слитьЗапись(b, l, r, нашаСвежее, целиком){
  if(!b) return нашаСвежее ? l : r;
  if(целиком) return (!_same(r,b) && _same(l,b)) ? r : l;   // меняли обе — наша, как и поле за полем
  const out={};
  new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)]).forEach(k=>{
    const мы=!_same(l[k],b[k]), они=!_same(r[k],b[k]);
    let v = они && !мы ? r[k] : l[k];
    // Без прижатия к нулю: ниже нуля сумма бывает до поправки по работам (обе стороны списали
    // больше, чем было в общей точке), а поправка возвращает лишнее. Прижатый заранее ноль плюс
    // поправка рисовал граммы, которых нет. Прижимаем один раз — в слитьБазы, после поправки.
    if(мы && они && SYNC_COUNTERS.includes(k) && typeof b[k]==='number')
      v = округлиГ((+l[k]||0)+(+r[k]||0)-b[k]);
    if(v!==undefined) out[k]=v;
  });
  return out;
}
/* Список записей по id. Удалили с одной стороны, а с другой запись не трогали — удаляем;
   если с другой её успели поправить — правка важнее, запись остаётся. */
function слитьСписок(bl, ll, rl, нашаСвежее, целиком){
  const byId=a=>new Map((a||[]).filter(x=>x&&x.id!=null).map(x=>[x.id,x]));
  const B=byId(bl), L=byId(ll), R=byId(rl), out=[];
  (ll||[]).forEach(l=>{
    if(!l || l.id==null) return out.push(l);
    const r=R.get(l.id), b=B.get(l.id);
    if(r) out.push(слитьЗапись(b, l, r, нашаСвежее, целиком));
    else if(!b || !_same(l,b)) out.push(l);          // новая у нас или правили у нас
  });
  (rl||[]).forEach(r=>{
    if(!r || r.id==null || L.has(r.id)) return;
    const b=B.get(r.id);
    if(!b || !_same(r,b)) out.push(r);               // новая там или правили там
  });
  return out;
}
function слитьБазы(base, local, remote){
  const нашаСвежее=(+local._updatedAt||0) >= (+remote._updatedAt||0);
  const без=o=>{ const x={...o}; SYNC_LISTS.forEach(k=>delete x[k]); return x; };
  const out=слитьЗапись(base?без(base):null, без(local), без(remote), нашаСвежее);
  SYNC_LISTS.forEach(k=>{
    if(local[k]||remote[k]) out[k]=слитьСписок(base&&base[k], local[k], remote[k], нашаСвежее, SYNC_WHOLE.includes(k));
  });
  // Без общей точки остатки не складываются по разнице (берётся одна база) — и поправлять нечего.
  if(base && Array.isArray(out.materials)){
    const п=поправкаСкладаПоРаботам(base.works, local.works, remote.works, out.works);
    out.materials.forEach(m=>{
      if(!m) return;
      if(п[m.id]) m.остаток_г=округлиГ((+m.остаток_г||0)+п[m.id]);
      if(typeof m.остаток_г==='number' && m.остаток_г<0) m.остаток_г=0;   // ноль — один раз, в конце
    });
  }
  return out;
}
/* Сколько работа держит списанным со склада, по материалам. Удалённая (нет записи) и
   «задним числом» — ничего. Легаси-оксид (оксид_id/факт_оксида) не считаем: правка работы
   его не возвращает, а только удаление — по нему разница сторон и так не сходится. */
function списаниеРаботы(w){
  const out={};
  if(!w || w.без_склада) return out;
  (w.шаги||[]).forEach(s=>{ if(s && s.материал_id!=null) out[s.материал_id]=(out[s.материал_id]||0)+спис(s); });
  return out;
}
/* Поправка остатков после слияния, по материалам: {материал_id: граммы}.
   Остаток уже сложен по разнице: base + (наш − base) + (их − base). Каждая сторона, тронув
   работу, сдвинула склад на (сп_b − сп_своя): правка вернула старое списание и сделала новое,
   удаление — только вернула. В сумме склад = base + (сп_b − сп_l) + (сп_b − сп_r), а нужен
   base + (сп_b − сп_k), где k — версия, оставшаяся после слияния (или ничего, если удалена).
   Разница: сп_l + сп_r − сп_b − сп_k. Новая работа с одной стороны даёт 0, нетронутая — тоже. */
function поправкаСкладаПоРаботам(bw, lw, rw, kw){
  const byId=a=>new Map((a||[]).filter(x=>x&&x.id!=null).map(x=>[x.id,x]));
  const B=byId(bw), L=byId(lw), R=byId(rw), K=byId(kw), out={};
  new Set([...B.keys(), ...L.keys(), ...R.keys()]).forEach(id=>{
    const b=B.get(id), l=L.get(id), r=R.get(id);
    if(_same(l,b) && _same(r,b)) return;                 // с обеих сторон не трогали
    const сп=[l, r, b, K.get(id)].map(списаниеРаботы);
    new Set(сп.flatMap(Object.keys)).forEach(mid=>{
      const d=(сп[0][mid]||0)+(сп[1][mid]||0)-(сп[2][mid]||0)-(сп[3][mid]||0);
      if(d) out[mid]=округлиГ((out[mid]||0)+d);
    });
  });
  return out;
}

/* ==================== СИНХРОНИЗАЦИЯ С СЕРВЕРОМ ==================== */
const SYNC_KEY='colorist_sync';
const SYNC_BASE_KEY='colorist_sync_base';   // общая версия для слияния, см. выше
function syncCfg(){ try{ return JSON.parse(localStorage.getItem(SYNC_KEY))||null; }catch(e){ return null; } }
function syncBase(){ try{ return JSON.parse(localStorage.getItem(SYNC_BASE_KEY))||null; }catch(e){ return null; } }
let _syncT=null, _sync={at:+localStorage.getItem('colorist_sync_at')||0, err:null, busy:false};
/* Восстановление из копии и сброс — осознанная замена: следующий обмен заливает базу как есть.
   Флаг в localStorage — чтобы пережить закрытие приложения до обмена. Без подключённого
   сервера не ставим: подключение и так берёт данные сервера, а забытый флаг потом затёр бы его. */
const SYNC_FORCE_KEY='colorist_sync_force';
function syncReplaceNext(){ const c=syncCfg(); if(c&&c.url) localStorage.setItem(SYNC_FORCE_KEY,'1'); }
/* Учёт на устройстве пропал при подключённом сервере — load() начал с пустой базы и ставит этот флаг:
   первый удачный обмен берёт базу сервера, даже если до него успели что-то внести (тогда база уже
   не пустая, и проверка базаПуста не спасает). Флаг в localStorage — чтобы пережить перезапуск
   без сети. Замена (SYNC_FORCE_KEY) сильнее. */
const SYNC_TAKE_KEY='colorist_sync_take';
function syncUrl(c){ return c.url.replace(/\/+$/,'')+'/data'; }
function scheduleSync(){ const c=syncCfg(); if(!c||!c.url) return; clearTimeout(_syncT); _syncT=setTimeout(pushSync, 2000); }
/* Запоминаем то, что теперь лежит на сервере (строкой — снятой ДО ожидания ответа:
   пока шёл запрос, DB могли успеть поправить, это уже следующий обмен). */
function markSynced(json){
  try{ localStorage.setItem(SYNC_BASE_KEY, json); }catch(e){}
  _sync.at=Date.now(); _sync.err=null;
  localStorage.setItem('colorist_sync_at', String(_sync.at));
  localStorage.setItem(BK_KEY, String(_sync.at)); // серверная копия = резервная копия
}
/* Обмены идут строго по одному: два параллельных перетёрли бы друг друга. */
let _syncRun=Promise.resolve();
function pushSync(){ _syncRun=_syncRun.then(syncNow, syncNow); return _syncRun; }
const pullSync=pushSync;   // при старте — тот же обмен: сам решит, тянуть, слать или сливать
async function syncNow(){
  const c=syncCfg(); if(!c||!c.url) return false;
  _sync.busy=true;
  try{
    const h={'X-Key':c.key||''};
    // Свежесть — меткой в адресе, не cache:'no-store': с ней Safari на iPhone добавляет к запросу
    // Cache-Control и Pragma, сервер их в CORS не разрешает — и обмен падал с «Load failed».
    const r=await fetch(syncUrl(c)+'?t='+Date.now(), {headers:h});
    if(r.status===401) throw new Error('неверный ключ');
    let remote=null;
    if(r.status!==404){                                // 404 — на сервере пусто
      if(!r.ok) throw new Error('HTTP '+r.status);
      remote=await r.json();
      if(!remote || !remote.db) remote=null;
    }
    const base=syncBase();
    const rAt=remote ? (+remote.updatedAt||+remote.db._updatedAt||0) : 0;
    const заменить=!!localStorage.getItem(SYNC_FORCE_KEY);
    // Начали с пустой при подключённом сервере (см. SYNC_TAKE_KEY): на сервере учёт — берём его.
    // Сервер пуст или 404 — брать нечего, флаг снимаем и обмениваемся как обычно.
    // Внесённое до обмена (работа, услуга, трата) не теряем: добавляем к серверной базе и отправляем.
    if(localStorage.getItem(SYNC_TAKE_KEY)){
      if(!заменить && remote && !базаПуста(remote.db)){
        if(сПропавшимНечегоДобавить(DB, remote.db)){ взятьСервер(remote); localStorage.removeItem(SYNC_TAKE_KEY); return true; }
        DB=объединитьСПропавшим(DB, remote.db); мигрируй();
        DB._updatedAt=Date.now(); localStorage.setItem(KEY, JSON.stringify(DB));
        const json=JSON.stringify(DB);
        const p=await fetch(syncUrl(c), {method:'PUT', headers:{...h,'Content-Type':'application/json'},
          body:JSON.stringify({updatedAt:DB._updatedAt, db:DB})});
        if(!p.ok) throw new Error('HTTP '+p.status);
        markSynced(json); localStorage.removeItem(SYNC_TAKE_KEY);
        go(TAB); toast('Данные объединены с сервером ✓');
        return true;
      }
      localStorage.removeItem(SYNC_TAKE_KEY);
    }
    // Пропал или побился localStorage — load() начал с пустой базы и сохранил её, и по меткам
    // выходит «менялись мы». Отправь мы её — сервер затёр бы учёт (копия дня хранит только утро).
    // Пустую базу на сервер с данными не шлём никогда: берём серверную, как при «Подключить».
    // Кроме осознанной замены — «Удалить все данные» и «Восстановить из копии».
    if(!заменить && remote && базаПуста(DB) && !базаПуста(remote.db)) return взятьСервер(remote);
    const мы = !base || (+DB._updatedAt||0)!==(+base._updatedAt||0);
    const они = !!remote && (!base || rAt!==(+base._updatedAt||0));
    const put=async()=>{
      const json=JSON.stringify(DB);
      const p=await fetch(syncUrl(c), {method:'PUT', headers:{...h,'Content-Type':'application/json'},
        body:JSON.stringify({updatedAt:DB._updatedAt||Date.now(), db:DB})});
      if(!p.ok) throw new Error('HTTP '+p.status);
      markSynced(json);
    };
    if(заменить || !remote){ await put(); localStorage.removeItem(SYNC_FORCE_KEY); return true; }
    if(remote && rAt===(+DB._updatedAt||0)){ markSynced(JSON.stringify(remote.db)); return true; }  // уже одно и то же
    if(!они){ if(мы) await put(); else markSynced(JSON.stringify(remote.db)); return true; }
    if(!мы) return взятьСервер(remote);                 // менялось только там — просто берём
    DB=слитьБазы(base, DB, remote.db); мигрируй();      // менялись обе стороны
    DB._updatedAt=Date.now(); localStorage.setItem(KEY, JSON.stringify(DB));
    await put();
    go(TAB); toast('Объединено с изменениями с другого устройства ✓');
    return true;
  }catch(e){ _sync.err=(e&&e.message)||'нет связи'; return false; }
  finally{ _sync.busy=false; if(TAB==='settings') go('settings'); }
}
/* Учёт на телефоне пропал (SYNC_TAKE_KEY), а до первого обмена в пустую базу успели что-то внести.
   Серверная база — главная: её записи и остатки не трогаем; записи телефона, которых на сервере нет
   (по id), добавляем. Списки — те, что человек заводит руками. Нормы не берём: в пустой базе это
   нормы по умолчанию, они и так есть на сервере. */
const _СПИСКИ_ПРОПАВШЕГО=['services','works','expenses','materials','поставщики','equipment','словарь'];
function объединитьСПропавшим(local, remote){
  const out=JSON.parse(JSON.stringify(remote));
  _СПИСКИ_ПРОПАВШЕГО.forEach(k=>{
    const есть=new Set((out[k]||[]).map(x=>x&&x.id));
    const новые=(local[k]||[]).filter(x=>x && !есть.has(x.id));
    if(новые.length) out[k]=[...(out[k]||[]), ...JSON.parse(JSON.stringify(новые))];
  });
  return out;
}
function сПропавшимНечегоДобавить(local, remote){
  return _СПИСКИ_ПРОПАВШЕГО.every(k=>{ const есть=new Set((remote[k]||[]).map(x=>x&&x.id));
    return (local[k]||[]).every(x=>!x || есть.has(x.id)); });
}
/* Нет ни материалов, ни работ, ни услуг — так выглядит пустой старт (seed) и сброс. */
function базаПуста(db){
  return !db || !((db.materials||[]).length || (db.works||[]).length || (db.services||[]).length);
}
/* «Подключить» заменяет базу телефона серверной. Молча — только когда терять нечего: на телефоне
   пусто (новый телефон), на сервере пусто, или это одна и та же база. Иначе спрашиваем: копия,
   восстановленная без интернета, пропадала при подключении без вопроса. Метка времени — не
   содержание: та же копия, сохранённая в другой момент, остаётся той же. */
function нужноСпроситьПриПодключении(local, remote){
  if(базаПуста(local) || базаПуста(remote)) return false;
  const без=db=>{ const x={...db}; delete x._updatedAt; return x; };
  return !_same(без(local), без(remote));
}
/* Заменить свою базу серверной. Без save(): метка и база остаются серверными, а scheduleSync
   тут же отправил бы её обратно. */
function взятьСервер(remote){
  DB=remote.db; мигрируй();
  localStorage.setItem(KEY, JSON.stringify(DB));
  markSynced(JSON.stringify(remote.db));
  go(TAB); toast('Данные обновлены с сервера ✓');
  return true;
}
/* Коротко — для строки в Настройках: «2 мин назад ✓», «ошибка», «не подключён». */
function _давно(ms){
  const m=Math.floor((Date.now()-ms)/60000);
  if(m<1) return 'только что';
  if(m<60) return m+' мин назад';
  const ч=Math.floor(m/60); if(ч<24) return ч+' ч назад';
  const д=Math.floor(ч/24); return д+' '+plural(д,'день','дня','дней')+' назад';
}
function syncStatusShort(){
  const c=syncCfg();
  if(!c||!c.url) return 'не подключён';
  if(location.protocol==='https:' && /^http:\/\//i.test(c.url)) return '<span style="color:var(--red)">адрес по http</span>';
  if(_sync.err) return '<span style="color:var(--red)">ошибка</span>';
  if(!_sync.at) return 'ещё не было';
  return '<span style="color:var(--green)">'+_давно(_sync.at)+' ✓</span>';
}
/* Ключ сервера — латиница и цифры: он уходит в заголовке, а заголовок кириллицы не принимает. */
function ошибкаКлюча(k){ return /^[A-Za-z0-9]*$/.test(k||'') ? '' : 'латиница и цифры'; }
async function connectSync(){
  let url=(document.getElementById('sy_url').value||'').trim().replace(/\/+$/,'');
  const keyEl=document.getElementById('sy_key'), key=(keyEl.value||'').trim();
  if(!url) return toast('Введите адрес сервера');
  // кириллица в заголовке X-Key роняла fetch непонятной ошибкой — запрос не отправляем, статус у поля
  const ошКлюч=ошибкаКлюча(key); статусПоля(keyEl, ошКлюч); if(ошКлюч) return;
  if(!/^https?:\/\//i.test(url)) url='https://'+url;             // протокол забыли — ставим сами
  if(location.protocol==='https:' && /^http:\/\//i.test(url))
    url='https://'+url.slice(7);                                  // http с https-страницы браузер заблокирует
  toast('Проверяю связь…');
  // Настройки сервера пишем, только когда подключаемся: отказ на вопросе ничего не должен менять.
  const подключить=()=>{
    localStorage.removeItem(SYNC_FORCE_KEY); localStorage.removeItem(SYNC_BASE_KEY);   // новое подключение — с чистого листа
    localStorage.setItem(SYNC_KEY, JSON.stringify({url,key}));
  };
  // При подключении сервер — источник истины: если там есть данные, берём их
  // (иначе свежеустановленное приложение затёрло бы учёт своей пустой базой).
  try{
    const r=await fetch(url+'/data', {headers:{'X-Key':key}});
    if(r.status===401) throw new Error('неверный ключ');
    let remote=null;                                   // 404 — на сервер ещё ни разу не писали
    if(r.status!==404){
      if(!r.ok) throw new Error('HTTP '+r.status);
      remote=await r.json();
      if(!remote || !remote.db || !Array.isArray(remote.db.materials)) throw new Error('на сервере не данные учёта');
    }
    // Сервер пуст — заливаем своё. Пустая база с ответом 200 бывает после «Удалить все данные» на
    // другом устройстве: раньше телефон молча брал эту пустоту вместо своего учёта.
    if(!remote || базаПуста(remote.db)){
      подключить();
      // Пустую серверную базу — общей точкой: обмен увидит «менялись только мы» и отправит учёт как
      // есть. Без общей точки он слил бы базы, и в полях вне списков победила бы более свежая — пустая.
      if(remote) localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(remote.db));
      const ok=await pushSync();
      if(!ok) throw new Error(_sync.err||'нет связи');
      toast('Подключено, данные сохранены на сервер ✓'); go('settings'); return;
    }
    const взять=()=>{
      подключить();
      DB=remote.db; мигрируй();
      localStorage.setItem(KEY, JSON.stringify(DB));
      markSynced(JSON.stringify(remote.db));
      go('settings'); toast('Подключено, данные загружены с сервера ✓');
    };
    if(!нужноСпроситьПриПодключении(DB, remote.db)) return взять();
    const s=remote.db, n=a=>(a||[]).length;
    const сколько=(k,a,b,c)=>n(s[k])+' '+plural(n(s[k]),a,b,c);
    let взяли=false;
    confirmDo(`На сервере уже есть учёт: ${сколько('materials','материал','материала','материалов')}, ${
      сколько('works','работа','работы','работ')}, ${сколько('expenses','трата','траты','трат')}. Взять его? Текущие данные на телефоне заменятся.`,
      ()=>{ взяли=true; взять(); closeSheet(); }, 'Взять с сервера');
    // Об отмене confirmDo не сообщает (core.js общий для всех окон): окно закрылось, а «Взять» не
    // нажали — значит, отмена. Шторка с адресом и ключом остаётся: кнопка закрывает её, только
    // когда сервер подключён, — передумает, нажмёт «Подключить» ещё раз, не вводя заново.
    const bg=document.getElementById('confirmBg');
    if(bg){
      const послеКлика=()=>{
        if(bg.classList.contains('open')) return;          // нажали в окне мимо кнопок
        bg.removeEventListener('click', послеКлика);
        if(!взяли) toast('Не подключено');
      };
      bg.addEventListener('click', послеКлика);
    }
  }catch(e){
    _sync.err=(e&&e.message)||'нет связи';
    go('settings'); toast('Не удалось: '+_sync.err);
  }
}
function disconnectSync(){
  confirmDo('Отключить синхронизацию с сервером? Данные на сервере останутся, но обновляться перестанут.', ()=>{
    [SYNC_KEY, SYNC_BASE_KEY, SYNC_FORCE_KEY, SYNC_TAKE_KEY].forEach(k=>localStorage.removeItem(k)); go('settings'); toast('Синхронизация отключена'); }, 'Отключить');
}
window.addEventListener('online', ()=>{ pushSync(); });

/* ==================== РЕЗЕРВНЫЕ КОПИИ ==================== */
const BK_KEY='colorist_backup_at';
function backupShort(){                    // для строки в Настройках
  const t=localStorage.getItem(BK_KEY);
  if(!t) return '<span style="color:var(--amber)">не было</span>';
  const д=Math.floor((Date.now()-+t)/86400000);
  if(д===0) return 'сегодня';
  if(д===1) return 'вчера';
  const s=д+' '+plural(д,'день','дня','дней')+' назад';
  return д>7?`<span style="color:var(--amber)">${s}</span>`:s;
}
function backupBlob(){
  const data={...DB, _экспорт:todayISO(), _приложение:'colorist-app'};
  return new Blob([JSON.stringify(data,null,1)], {type:'application/json'});
}
function backupName(){ return 'учёт-колорист-'+todayISO()+'.json'; }
function markBackedUp(){ localStorage.setItem(BK_KEY, String(Date.now())); }
function downloadBackup(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(backupBlob()); a.download=backupName();
  document.body.appendChild(a); a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();},1000);
  markBackedUp(); toast('Копия скачана'); go('settings');
}
async function shareBackup(){
  const file=new File([backupBlob()], backupName(), {type:'application/json'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file], title:'Резервная копия учёта'});
      markBackedUp(); toast('Копия отправлена'); go('settings'); return; }
    catch(e){ if(e.name==='AbortError') return; }
  }
  downloadBackup(); // на компьютере «поделиться» нет — просто скачиваем
}
/* Вопрос перед восстановлением: «(73 материала, 79 работ)», числа — со склонением. */
function текстВосстановления(data){
  const m=(data.materials||[]).length, n=(data.works||[]).length;
  return `Восстановить данные из копии${data._экспорт?' от '+data._экспорт:''}? (${m} ${plural(m,'материал','материала','материалов')}, ${
    n} ${plural(n,'работа','работы','работ')}). Текущие данные будут заменены.`;
}
function importBackup(input){
  const f=input.files && input.files[0]; input.value='';
  if(!f) return;
  const r=new FileReader();
  r.onload=()=>{
    let data=null;
    try{ data=JSON.parse(r.result); }catch(e){}
    if(!data || !Array.isArray(data.materials) || !Array.isArray(data.works))
      return toast('Это не файл копии учёта');
    confirmDo(текстВосстановления(data), ()=>{
      delete data._экспорт; delete data._приложение;
      DB=data; мигрируй();
      syncReplaceNext();   // копия заменяет базу и на сервере, а не сливается с ней
      save(); markBackedUp(); go('stock'); toast('Данные восстановлены ✓');
      if(нужнаСверкаСклада()) сверкаСкладаSheet();   // копия старше задания 26 — склад полями сверить
    }, 'Восстановить');
  };
  r.readAsText(f);
}
