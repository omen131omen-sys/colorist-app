/* ==================== ЦЕХ «ОБОЛОЧКА» ====================
   Навигация по вкладкам, кнопки внизу экрана (FAB) и запуск приложения.
   Подключается ПОСЛЕДНИМ: к этому моменту все render-функции цехов уже объявлены.
   Подробно: docs/workshops/app.md */

/* ==================== НАВИГАЦИЯ ==================== */
let TAB = 'stock';
const TABS = {
  stock:   {t:'Склад', s:'Материалы и остатки', r:renderStock},
  services:{t:'Услуги', s:'Прайс-лист', r:renderServices},
  works:   {t:'Работы', s:'Журнал по дням', r:renderWorks},
  expenses:{t:'Расход', s:'Траты и оборудование', r:renderExpenses},
  report:  {t:'Отчёт', s:'Аналитика', r:renderReport},
  settings:{t:'Настройки', s:'Синхронизация и копии', r:renderSettings},
};
function go(tab){
  if(отлив()) return Отлив.go(tab);   // «Отлив» рисует свои экраны (js/otliv.js); окна и данные общие
  TAB=tab;
  document.querySelectorAll('nav.tabbar button').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  document.getElementById('gearBtn').classList.toggle('on', tab==='settings');
  const cfg = TABS[tab];
  document.getElementById('hTitle').textContent = cfg.t; document.getElementById('hSub').textContent = cfg.s;
  document.getElementById('view').innerHTML = cfg.r();
  document.getElementById('fabWrap').innerHTML = fabFor(tab);
  window.scrollTo(0,0);
}
function fabFor(tab){
  // Приход бывает после каждой закупки, новый материал — редко: ему хватит «＋».
  // На пустом складе приходовать нечего: обе кнопки — на самом экране («Добавить материал», «Завести списком»).
  if(tab==='stock' && !DB.materials.length) return '';
  if(tab==='stock') return `<div class="row" style="gap:8px">
    <button class="btn" style="flex:1;width:auto" onclick="incomingSheet()">📥 Приход списком</button>
    <button class="btn ghost" style="flex:none;width:54px;padding:12px 0" onclick="editMaterial()" aria-label="Добавить материал">＋</button>
  </div>`;
  if(tab==='services') return `<button class="btn" onclick="editService()">＋ Новая услуга</button>`;
  if(tab==='works') return `<button class="btn" onclick="newWork()">＋ Работа</button>`;
  if(tab==='expenses') return `<button class="btn" onclick="editExpense()">＋ Добавить расход</button>`;
  return '';
}

/* ==================== ЗНАЧКИ НАСТРОЕК ====================
   Экран настроек (цех «Настройки») — группами строк со значками; значки живут здесь, в оболочке. */
const svgИк=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ИК={
  theme:svgИк('<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8v16.4A8.2 8.2 0 0 0 12 3.8Z" fill="currentColor" stroke="none"/>'),
  order:svgИк('<path d="M3.5 4.5h2.2l2 10.2h10.4l1.9-7.2H6.6"/><circle cx="9.2" cy="18.6" r="1.4"/><circle cx="16.6" cy="18.6" r="1.4"/>'),
  dict:svgИк('<path d="M5.5 5.5A2 2 0 0 1 7.5 3.5h11v14h-11a2 2 0 0 0-2 2Z"/><path d="M5.5 19.5a2 2 0 0 0 2 2h11v-4"/><path d="M9.5 8h5M9.5 11h3.5"/>'),
  care:svgИк('<path d="M12 3.2s6.4 7.2 6.4 11.4a6.4 6.4 0 0 1-12.8 0c0-4.2 6.4-11.4 6.4-11.4Z"/>'),
  mic:svgИк('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>'),
  cloud:svgИк('<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.5a4.5 4.5 0 0 0 0 9Z"/>'),
  archive:svgИк('<rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>'),
  trash:svgИк('<path d="M4.5 7h15M9.5 7V4.8h5V7"/><path d="M6.5 7l.9 12.2A2 2 0 0 0 9.4 21h5.2a2 2 0 0 0 2-1.8L17.5 7"/><path d="M10.5 11v6M13.5 11v6"/>'),
};
// Нажатие на номер сборки в Настройках: размеры экрана — для разбора вёрстки на её телефоне
function размерыЭкрана(){ toast(`экран ${screen.width}×${screen.height} · окно ${innerWidth}×${innerHeight}`); }

/* Init */
document.querySelectorAll('nav.tabbar button').forEach(b=>b.addEventListener('click',()=>go(b.dataset.tab)));
load();
Отлив.старт();   // оформление: розовое или «Отлив» — до первой отрисовки
go('stock');
// склад перешёл на поля (задание 26) — сверка, пока мастер не нажала «Готово»; приложение работает и без неё
if(нужнаСверкаСклада()) сверкаСкладаSheet();
pullSync(); // при старте подтягиваем свежие данные с сервера (если подключён)
// Офлайн-режим при открытии по https (на file:// и в песочнице тихо пропускается)
if('serviceWorker' in navigator && location.protocol==='https:'){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
// Просим браузер не стирать хранилище при нехватке места
if(navigator.storage && navigator.storage.persist){ navigator.storage.persist().catch(()=>{}); }
// Прячем заставку
setTimeout(()=>{ const s=document.getElementById('splash'); if(s){ s.classList.add('hide'); setTimeout(()=>s.remove(),600); } }, 950);
