/* Цех «Синхронизация»: обмен с сервером (syncNow) на подставном fetch.
   Главное — пустая база (пропал или побился localStorage) не затирает учёт на сервере. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, emptyDB, mat } = require('./helpers');

const СЕРВЕР = emptyDB({
  _updatedAt: 500,
  materials: [mat('m1', 'HS', 'Краска 6.2', 'краска', 93, 892, 50)],
  works: [{ id: 'w1', дата: '2026-11-24', шаги: [], цена: 3000 }],
  services: [{ id: 's1', название: 'Тонирование', цена_от: 3000 }],
});

/* Приложение с подключённым сервером. server — что лежит на сервере (null → 404).
   Возвращает app и журнал запросов: [{method, body}]. */
function приложение(server) {
  const запросы = [];
  const fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    if (method === 'PUT') {
      запросы.push({ method, body: JSON.parse(opts.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    запросы.push({ method });
    if (!server) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify({ updatedAt: server._updatedAt, db: server })) };
  };
  const app = loadApp(undefined, { fetch, setTimeout: () => 0, clearTimeout: () => {} });
  // go, TAB и toast живут в app.js и core.js с DOM — здесь заглушки
  app.run('go=function(){}; TAB="stock"; toast=function(){}; 0');
  app.run('localStorage.setItem(SYNC_KEY, JSON.stringify({url:"https://sync.test", key:"k"}))');
  return { app, запросы };
}
const пут = запросы => запросы.filter(q => q.method === 'PUT');

test('битая локальная база при данных на сервере: на сервер ничего не уходит, берём серверную', async () => {
  const { app, запросы } = приложение(СЕРВЕР);
  app.run('localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(__arg))', СЕРВЕР);   // общая точка = сервер
  app.run('localStorage.setItem(KEY, \'{"битый\')');
  app.run('load()');                                    // пустой старт + save(): «менялись мы»
  assert.equal(await app.runAsync('syncNow()'), true);
  assert.deepEqual(пут(запросы), []);
  assert.deepEqual(app.run('DB.materials.map(m=>m.id)'), ['m1']);
  assert.deepEqual(app.run('DB.works.map(w=>w.id)'), ['w1']);
  assert.deepEqual(app.run('JSON.parse(localStorage.getItem(KEY)).materials.map(m=>m.id)'), ['m1']);
  assert.equal(app.run('syncBase()._updatedAt'), 500, 'общая точка — серверная база');
});

test('пустая база без общей точки (новый телефон) тоже не затирает сервер', async () => {
  const { app, запросы } = приложение(СЕРВЕР);
  app.run('load()');
  await app.runAsync('syncNow()');
  assert.deepEqual(пут(запросы), []);
  assert.deepEqual(app.run('DB.services.map(s=>s.id)'), ['s1']);
});

test('«Удалить все данные» / «Восстановить из копии» — флаг замены: пустая база уходит на сервер', async () => {
  const { app, запросы } = приложение(СЕРВЕР);
  app.run('localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(__arg))', СЕРВЕР);
  app.run('localStorage.setItem(KEY, JSON.stringify(__arg)); load()', СЕРВЕР);
  app.run('DB=seed(); syncReplaceNext(); save()');      // как resetData() в settings.js
  await app.runAsync('syncNow()');
  const p = пут(запросы);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].body.db.materials, []);
  assert.equal(app.run('localStorage.getItem(SYNC_FORCE_KEY)'), null, 'флаг снят после замены');
});

test('обычная база, менялись только мы — PUT, как раньше', async () => {
  const { app, запросы } = приложение(СЕРВЕР);
  app.run('localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(__arg))', СЕРВЕР);
  app.run('localStorage.setItem(KEY, JSON.stringify(__arg)); load()', СЕРВЕР);
  app.run('DB.materials[0].остаток_г = 36; save()');
  await app.runAsync('syncNow()');
  const p = пут(запросы);
  assert.equal(p.length, 1);
  assert.equal(p[0].body.db.materials[0].остаток_г, 36);
});

test('на сервере пусто — пустая база уходит туда, как раньше', async () => {
  const { app, запросы } = приложение(null);
  app.run('load()');
  await app.runAsync('syncNow()');
  assert.equal(пут(запросы).length, 1);
});

/* Пропал localStorage, сервер недоступен, а работу внести успели: база уже не пустая, и защита
   «пустую не шлём» не срабатывала — первый же обмен сливал одну работу с учётом сервера и
   отправлял. load() теперь помечает «взять с сервера при первом удачном обмене». */
test('пустой старт при подключённом сервере, до обмена внесли работу — объединяем: работа осталась, серверное цело', async () => {
  // задание 20: раньше внесённое до первого обмена молча пропадало (тост «Данные обновлены с сервера»)
  const { app, запросы } = приложение(СЕРВЕР);
  app.run('__тост=[]; toast=function(t){ __тост.push(t); }; 0');
  app.run('localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(__arg))', СЕРВЕР);
  app.run('load()');
  app.run('DB.services.push({id:"sНов", название:"Консультация", цена_от:1000}); DB.works.push({id:"wНов", дата:"2026-12-12", шаги:[], цена:1500}); save()');
  assert.equal(await app.runAsync('syncNow()'), true);
  assert.deepEqual(app.run('DB.works.map(w=>w.id)'), ['w1', 'wНов']);
  assert.deepEqual(app.run('DB.services.map(s=>s.id)'), ['s1', 'sНов']);
  assert.deepEqual(app.run('DB.materials.map(m=>[m.id, m.остаток_г])'), [['m1', 50]], 'остатки — серверные');
  const p = пут(запросы);
  assert.equal(p.length, 1, 'объединённое ушло на сервер');
  assert.deepEqual(p[0].body.db.works.map(w => w.id), ['w1', 'wНов']);
  assert.deepEqual(app.run('JSON.parse(localStorage.getItem(KEY)).works.map(w=>w.id)'), ['w1', 'wНов']);
  assert.equal(app.run('__тост[__тост.length-1]'), 'Данные объединены с сервером ✓');
  assert.equal(app.run('localStorage.getItem("colorist_sync_take")'), null);
  // дальше — обычный обмен: своя правка уходит на сервер
  app.run('DB.materials[0].остаток_г = 40; save()');
  await app.runAsync('syncNow()');
  assert.equal(пут(запросы).length, 2);
  assert.equal(пут(запросы)[1].body.db.materials[0].остаток_г, 40);
});

test('пустой старт, до обмена ничего не внесли — берём серверную без PUT, как раньше', async () => {
  const { app, запросы } = приложение(СЕРВЕР);
  app.run('localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(__arg))', СЕРВЕР);
  app.run('load()');
  assert.equal(await app.runAsync('syncNow()'), true);
  assert.deepEqual(пут(запросы), []);
  assert.deepEqual(app.run('DB.works.map(w=>w.id)'), ['w1']);
});

test('объединение с сервером: по id — услуги, работы, траты, материалы, поставщики; серверное не трогаем', () => {
  const { app } = приложение(СЕРВЕР);
  const тут = emptyDB({ materials: [mat('m1', 'HS', 'Краска 6.2', 'краска', 93, 892, 10), mat('m2', 'HS', 'Краска 7.1', 'краска', 93, 892, 93)],
    works: [{ id: 'w2', шаги: [] }], expenses: [{ id: 'e1', сумма: 100 }], поставщики: [{ id: 'p1', название: 'X' }] });
  const r = app.run('объединитьСПропавшим(__arg.тут, __arg.там)', { тут, там: СЕРВЕР });
  assert.deepEqual(r.materials.map(m => [m.id, m.остаток_г]), [['m1', 50], ['m2', 93]]);
  assert.deepEqual([r.works.map(w => w.id), r.expenses.map(e => e.id), r.поставщики.map(p => p.id), r.services.map(s => s.id)],
    [['w1', 'w2'], ['e1'], ['p1'], ['s1']]);
  assert.equal(app.run('сПропавшимНечегоДобавить(__arg.тут, __arg.там)', { тут: emptyDB(), там: СЕРВЕР }), true);
});

test('пустой старт, внесли работу, на сервере пусто — обычный PUT, флаг снят', async () => {
  const { app, запросы } = приложение(null);
  app.run('load()');
  app.run('DB.works.push({id:"wНов", дата:"2026-12-12", шаги:[], цена:1500}); save()');
  await app.runAsync('syncNow()');
  const p = пут(запросы);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].body.db.works.map(w => w.id), ['wНов']);
  assert.equal(app.run('localStorage.getItem("colorist_sync_take")'), null);
});

test('флаг «взять с сервера» ставится только при пустом старте с подключённым сервером', () => {
  const { app } = приложение(СЕРВЕР);
  app.run('localStorage.setItem(KEY, JSON.stringify(__arg)); load()', СЕРВЕР);
  assert.equal(app.run('localStorage.getItem("colorist_sync_take")'), null, 'учёт на месте');
  const без = loadApp(undefined, { setTimeout: () => 0, clearTimeout: () => {} });
  без.run('load()');
  assert.equal(без.run('localStorage.getItem("colorist_sync_take")'), null, 'сервер не подключён');
});

/* ---------- «Подключить»: спросить, прежде чем заменить непустую базу телефона ---------- */
const ТЕЛЕФОН = emptyDB({
  _updatedAt: 300,
  materials: [mat('m9', 'HS', 'Краска 9.2', 'краска', 93, 892, 70)],
  works: [{ id: 'w9', дата: '2026-09-23', шаги: [], цена: 2500 }],
});

test('решение «спрашивать»: пусто тут или там — нет; то же по содержанию — нет; иначе — да', () => {
  const app = loadApp();
  const спросить = (l, r) => app.run('нужноСпроситьПриПодключении(__arg.l, __arg.r)', { l, r });
  assert.equal(спросить(emptyDB(), СЕРВЕР), false, 'на телефоне пусто — терять нечего');
  assert.equal(спросить(ТЕЛЕФОН, emptyDB()), false, 'на сервере пусто');
  assert.equal(спросить({ ...СЕРВЕР, _updatedAt: 999 }, СЕРВЕР), false, 'та же база, другая метка');
  assert.equal(спросить(ТЕЛЕФОН, СЕРВЕР), true);
});

/* Не подключённое приложение с базой local; «Подключить» с подставным confirmDo:
   да — нажали «Взять с сервера», нет — «Отмена». */
function подключение(server, local, да) {
  const запросы = [];
  const fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    запросы.push(method === 'PUT' ? { method, body: JSON.parse(opts.body) } : { method });
    if (method === 'PUT') return { ok: true, status: 200, json: async () => ({ ok: true }) };
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify({ updatedAt: server._updatedAt, db: server })) };
  };
  const app = loadApp(undefined, { fetch, setTimeout: () => 0, clearTimeout: () => {} });
  app.run('go=function(){}; TAB="settings"; toast=function(){}; closeSheet=function(){}; 0');
  app.run('document.getElementById=id=>({sy_url:{value:"https://sync.test"}, sy_key:{value:"k"}})[id]||null; 0');
  app.run('var спросили=[]; confirmDo=function(msg,cb,yes){ спросили.push({msg,yes}); if(__да) cb(); }; var __да=' + (да ? 'true' : 'false') + '; 0');
  app.run('localStorage.setItem(KEY, JSON.stringify(__arg)); load()', local);
  return { app, запросы };
}

test('«Подключить» при своей базе: спросили с числами сервера, «Взять с сервера» — база серверная', async () => {
  const { app } = подключение(СЕРВЕР, ТЕЛЕФОН, true);
  await app.runAsync('connectSync()');
  const с = app.run('спросили');
  assert.equal(с.length, 1);
  assert.equal(с[0].yes, 'Взять с сервера');
  assert.match(с[0].msg, /1 материал, 1 работа, 0 трат/);
  assert.deepEqual(app.run('DB.materials.map(m=>m.id)'), ['m1']);
  assert.deepEqual(app.run('JSON.parse(localStorage.getItem(KEY)).works.map(w=>w.id)'), ['w1']);
  assert.equal(app.run('syncCfg().url'), 'https://sync.test');
});

test('«Подключить» при своей базе, «Отмена» — база прежняя, сервер не подключён, PUT не было', async () => {
  const { app, запросы } = подключение(СЕРВЕР, ТЕЛЕФОН, false);
  await app.runAsync('connectSync()');
  assert.equal(app.run('спросили').length, 1);
  assert.deepEqual(app.run('DB.materials.map(m=>m.id)'), ['m9']);
  assert.deepEqual(app.run('JSON.parse(localStorage.getItem(KEY)).works.map(w=>w.id)'), ['w9']);
  assert.equal(app.run('localStorage.getItem(SYNC_KEY)'), null);
  assert.deepEqual(пут(запросы), []);
});

test('«Подключить» на пустом телефоне — без вопроса берёт серверную, как раньше', async () => {
  const { app } = подключение(СЕРВЕР, emptyDB(), true);
  await app.runAsync('connectSync()');
  assert.equal(app.run('спросили').length, 0);
  assert.deepEqual(app.run('DB.materials.map(m=>m.id)'), ['m1']);
  assert.equal(app.run('syncCfg().url'), 'https://sync.test');
});

/* После «Удалить все данные» на другом устройстве сервер отвечает 200 с пустой базой. Раньше телефон
   молча брал эту пустоту; теперь — как 404: подключиться и залить своё. Метка пустой базы свежее
   телефонной — именно тогда слияние без общей точки отдало бы победу пустоте. */
test('«Подключить», на сервере пустая база (200) — PUT своей, база телефона на месте, без вопроса', async () => {
  const { app, запросы } = подключение(emptyDB({ _updatedAt: 900, нормы: [] }), ТЕЛЕФОН, true);
  await app.runAsync('connectSync()');
  assert.equal(app.run('спросили').length, 0);
  const p = пут(запросы);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].body.db.materials.map(m => m.id), ['m9']);
  assert.deepEqual(p[0].body.db.works.map(w => w.id), ['w9']);
  assert.deepEqual(app.run('DB.materials.map(m=>m.id)'), ['m9']);
  assert.deepEqual(app.run('JSON.parse(localStorage.getItem(KEY)).works.map(w=>w.id)'), ['w9']);
  assert.equal(app.run('syncCfg().url'), 'https://sync.test');
  assert.equal(app.run('syncBase().materials.length'), 1, 'общая точка — то, что ушло на сервер');
});
