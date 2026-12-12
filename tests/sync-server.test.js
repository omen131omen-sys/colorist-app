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
test('пустой старт при подключённом сервере, до обмена внесли работу — первый обмен берёт серверную, PUT нет', async () => {
  const { app, запросы } = приложение(СЕРВЕР);
  app.run('localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(__arg))', СЕРВЕР);
  app.run('load()');
  app.run('DB.works.push({id:"wНов", дата:"2026-12-12", шаги:[], цена:1500}); save()');
  assert.equal(await app.runAsync('syncNow()'), true);
  assert.deepEqual(пут(запросы), []);
  assert.deepEqual(app.run('DB.works.map(w=>w.id)'), ['w1']);
  assert.deepEqual(app.run('JSON.parse(localStorage.getItem(KEY)).materials.map(m=>m.id)'), ['m1']);
  // флаг снят: следующий обмен — обычный, своя правка уходит на сервер
  app.run('DB.materials[0].остаток_г = 40; save()');
  await app.runAsync('syncNow()');
  assert.equal(пут(запросы).length, 1);
  assert.equal(пут(запросы)[0].body.db.materials[0].остаток_г, 40);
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
