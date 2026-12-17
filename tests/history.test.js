/* Шторки и история браузера: «назад», «вперёд», быстрые закрыть-открыть-закрыть (Н3, Н4 регрессии 34).
   Браузер — модель: история — записи и позиция; back() и forward() отрабатывают не сразу, а со своим
   popstate (как в браузере), таймеры — очередь, которую тест прокручивает сам. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, emptyDB } = require('./helpers');

function браузер() {
  const записи = [{ state: null }];               // первая — сама страница
  let поз = 0, ушли = false;
  const слушатели = {}, события = [], таймеры = [];
  const window = { addEventListener: (t, f) => { (слушатели[t] = слушатели[t] || []).push(f); } };
  const сдвиг = d => события.push(() => {
    if (поз + d < 0) { ушли = true; return; }      // «назад» с первой записи — уход со страницы
    if (поз + d >= записи.length) return;
    поз += d;
    (слушатели.popstate || []).forEach(f => f({ state: записи[поз].state }));
  });
  const history = {
    get state() { return записи[поз].state; },
    get length() { return записи.length; },
    pushState(s) { записи.splice(поз + 1); записи.push({ state: s }); поз++; },
    back() { сдвиг(-1); },
    forward() { сдвиг(1); },
  };
  const элемент = () => {
    const к = new Set();
    return { innerHTML: '', textContent: '', style: {},
      classList: { add: c => к.add(c), remove: c => к.delete(c), contains: c => к.has(c) } };
  };
  const эл = {};
  ['sheet', 'sheetBg', 'sheetTitle', 'sheetBody', 'sheetFoot', 'fabWrap', 'confirmBg', 'confirmMsg', 'confirmYes']
    .forEach(id => { эл[id] = элемент(); });
  const document = { getElementById: id => эл[id] || null, querySelectorAll: () => [] };
  const setTimeout = f => { таймеры.push(f); return таймеры.length; };
  const app = loadApp(emptyDB(), { window, history, document, setTimeout, clearTimeout: () => {} });
  /* дать браузеру поработать: таймеры и popstate, пока есть что делать */
  const ждать = () => {
    for (let n = 0; n < 1000 && (таймеры.length || события.length); n++) (таймеры.shift() || события.shift())();
  };
  return {
    app, history, ждать,
    таймеры() { while (таймеры.length) таймеры.shift()(); },
    назад() { history.back(); ждать(); },
    вперёд() { history.forward(); ждать(); },
    открыта: () => эл.sheet.classList.contains('open'),
    get ушли() { return ушли; },
    get поз() { return поз; },
  };
}
const открыть = б => б.app.run(`openSheet('Т', '', [])`);
const закрыть = б => б.app.run('closeSheet()');

test('«назад» при открытой шторке закрывает её; следующее «назад» уходит со страницы', () => {
  const б = браузер();
  открыть(б); б.ждать();
  assert.equal(б.history.length, 2);
  б.назад();
  assert.equal(б.открыта(), false);
  assert.equal(б.ушли, false);
  б.назад();
  assert.equal(б.ушли, true);
});

test('крестик снимает запись шторки: одно «назад» после него уходит со страницы', () => {
  const б = браузер();
  открыть(б); б.ждать(); закрыть(б); б.ждать();
  assert.equal(б.поз, 0);
  б.назад();
  assert.equal(б.ушли, true);
});

test('Н3: «вперёд» после закрытия шторки — шторка не открывается, запись сразу снимается', () => {
  for (const как of ['назад', 'крестик']) {
    const б = браузер();
    открыть(б); б.ждать();
    if (как === 'назад') б.назад(); else { закрыть(б); б.ждать(); }
    б.вперёд();
    assert.equal(б.открыта(), false, как);
    assert.equal(б.поз, 0, как);                    // стоим на странице, а не на пустой записи шторки
    б.назад();
    assert.equal(б.ушли, true, как);                // одно «назад» — со страницы, как обычно
  }
});

test('Н4: закрыть-открыть-закрыть за один ход — одно снятие записи, страница на месте', () => {
  const б = браузер();
  открыть(б); б.ждать();
  б.app.run(`closeSheet(); openSheet('Т2', '', []); closeSheet()`);
  б.ждать();
  assert.equal(б.ушли, false);
  assert.equal(б.поз, 0);
  б.назад();
  assert.equal(б.ушли, true);
});

test('Н4: открыли, пока ждём popstate своего «назад», — запись шторке кладётся после его прихода', () => {
  const б = браузер();
  открыть(б); б.ждать();
  закрыть(б);
  б.таймеры();                                       // back() ушёл, его popstate ещё в пути
  открыть(б);                                        // тут открывают другую шторку
  assert.equal(б.history.length, 2);                 // pushState отложен: иначе back() снял бы новую запись
  б.ждать();
  assert.equal(б.открыта(), true);
  assert.equal(б.history.state && б.history.state.шторка, 1);
  б.назад();                                         // «назад» закрывает её, а не уводит со страницы
  assert.equal(б.открыта(), false);
  assert.equal(б.ушли, false);
  б.назад();
  assert.equal(б.ушли, true);
});

test('Н4: 20 циклов открыть/закрыть без пауз — приложение на месте, история не растёт, одно «назад» уходит', () => {
  for (const режим of ['за один ход', 'с popstate между']) {
    const б = браузер();
    for (let i = 0; i < 20; i++) {
      открыть(б);
      if (режим === 'с popstate между') б.ждать();
      закрыть(б);
      if (режим === 'с popstate между') б.ждать();
    }
    б.ждать();
    assert.equal(б.ушли, false, режим);
    assert.equal(б.открыта(), false, режим);
    assert.equal(б.поз, 0, режим);
    assert.ok(б.history.length <= 2, режим + ': записей ' + б.history.length);
    б.назад();
    assert.equal(б.ушли, true, режим);
  }
});

test('окно подтверждения: «назад» закрывает сначала его, потом шторку', () => {
  const б = браузер();
  открыть(б); б.ждать();
  б.app.run(`confirmDo('Удалить?', () => {})`);
  б.назад();
  assert.equal(б.app.run('подтверждениеОткрыто()'), false);
  assert.equal(б.открыта(), true);
  б.назад();
  assert.equal(б.открыта(), false);
  assert.equal(б.ушли, false);
  б.назад();
  assert.equal(б.ушли, true);
});

test('шторка с возвратом (выбор норм): крестик и «назад» открывают форму, а не закрывают; дальше — как обычно', () => {
  for (const как of ['назад', 'крестик']) {
    const б = браузер();
    б.app.run(`openSheet('Форма', '', []); __форма=0; 0`); б.ждать();
    б.app.run(`openSheet('Выбор', '', []); возвратШторки(()=>{ __форма++; openSheet('Форма', '', []); }); 0`); б.ждать();
    if (как === 'назад') б.назад(); else { закрыть(б); б.ждать(); }
    assert.equal(б.app.run('__форма'), 1, как);
    assert.equal(б.открыта(), true, как);           // форма снова открыта
    assert.equal(б.app.run('_возвратШторки'), null, как);
    assert.equal(б.history.state && б.history.state.шторка, 1, как);   // у формы своя запись в истории
    б.назад();                                        // форму «назад» закрывает обычным образом
    assert.equal(б.открыта(), false, как);
    assert.equal(б.app.run('__форма'), 1, как);
    assert.equal(б.ушли, false, как);
  }
});

test('возврат шторки снимает следующий openSheet: другая шторка закрывается сама', () => {
  const б = браузер();
  б.app.run(`openSheet('Выбор', '', []); возвратШторки(()=>{ throw new Error('не должен'); }); openSheet('Другая', '', []); 0`);
  б.ждать();
  закрыть(б); б.ждать();
  assert.equal(б.открыта(), false);
});
