/* Цех «Синхронизация»: трёхстороннее слияние баз с двух устройств. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, emptyDB, mat } = require('./helpers');

const app = loadApp();
const слить = (base, local, remote) => app.run('слитьБазы(__arg.b, __arg.l, __arg.r)', { b: base, l: local, r: remote });
const clone = o => JSON.parse(JSON.stringify(o));

const BASE = emptyDB({
  _updatedAt: 100,
  materials: [mat('m1', 'HS', 'Краска 6.2', 'краска', 93, 892, 50)],
  expenses: [{ id: 'e1', сумма: 100 }, { id: 'e2', сумма: 200 }],
  services: [{ id: 's1', название: 'Тонирование', цена_от: 3000 }],
});

test('остаток, изменённый на обоих устройствах, складывается по разнице', () => {
  const l = clone(BASE), r = clone(BASE);
  l.materials[0].остаток_г = 36;      // телефон списал 14
  r.materials[0].остаток_г = 236;     // планшет оприходовал 186
  l._updatedAt = 200; r._updatedAt = 300;
  assert.equal(слить(BASE, l, r).materials[0].остаток_г, 222);
});

test('остаток не уходит в минус', () => {
  const l = clone(BASE), r = clone(BASE);
  l.materials[0].остаток_г = 10; r.materials[0].остаток_г = 0;
  assert.equal(слить(BASE, l, r).materials[0].остаток_г, 0);
});

test('новые записи с обеих сторон остаются', () => {
  const l = clone(BASE), r = clone(BASE);
  l.works.push({ id: 'wL' }); r.works.push({ id: 'wR' });
  assert.deepEqual(слить(BASE, l, r).works.map(w => w.id), ['wL', 'wR']);
});

test('удаление с одной стороны применяется, если с другой запись не трогали', () => {
  const l = clone(BASE), r = clone(BASE);
  r.expenses = r.expenses.filter(e => e.id !== 'e1');
  l.works.push({ id: 'wL' });
  assert.deepEqual(слить(BASE, l, r).expenses.map(e => e.id), ['e2']);
});

test('правка важнее удаления', () => {
  const l = clone(BASE), r = clone(BASE);
  r.expenses = r.expenses.filter(e => e.id !== 'e1');
  l.expenses[0].сумма = 150;
  assert.deepEqual(слить(BASE, l, r).expenses.find(e => e.id === 'e1'), { id: 'e1', сумма: 150 });
});

test('разные поля одной записи с разных устройств — обе правки', () => {
  const l = clone(BASE), r = clone(BASE);
  l.services[0].цена_от = 3500;
  r.services[0].название = 'Тонирование волос';
  assert.deepEqual(слить(BASE, l, r).services[0], { id: 's1', название: 'Тонирование волос', цена_от: 3500 });
});

test('одно поле с обеих сторон — побеждает своё устройство', () => {
  const l = clone(BASE), r = clone(BASE);
  l.services[0].цена_от = 3500; r.services[0].цена_от = 4000;
  assert.equal(слить(BASE, l, r).services[0].цена_от, 3500);
});

test('без общей точки: объединение, при расхождении — более свежая база', () => {
  const l = clone(BASE), r = clone(BASE);
  l._updatedAt = 500; r._updatedAt = 400;
  l.expenses[0].сумма = 111; r.expenses[0].сумма = 222;
  r.works.push({ id: 'wR' });
  const out = слить(null, l, r);
  assert.equal(out.expenses[0].сумма, 111);
  assert.deepEqual(out.works.map(w => w.id), ['wR']);
});

/* ===== Работа — неделимая запись, склад — под оставленную версию =====
   Оксид: 1000 г в упаковке, на складе после работы 100 г; работа списала 84 г. */
const РАБОТА = {
  id: 'w1', дата: '2026-11-24', услуга_id: 's1', услуга_назв: 'Тонирование',
  шаги: [{ название: 'Оксид 6%', материал_id: 'ox', факт_граммы: 84, оксид_id: null, факт_оксида: 0, списано: 84 }],
  нормы: [], цена: 5000, себестоимость: 76, маржа: 4924, без_склада: false,
};
const W_BASE = emptyDB({
  _updatedAt: 100,
  materials: [mat('ox', 'HS', 'Оксид 6% · HS', 'оксид', 1000, 900, 100), mat('m2', 'HS', 'Краска 6.2', 'краска', 93, 892, 50)],
  works: [РАБОТА],
});
const остаток = (db, id) => db.materials.find(m => m.id === id).остаток_г;
// Правка граммов на устройстве: как saveWork — вернуть списанное, списать новое, пересчитать.
function правьГраммы(db, г) {
  const w = db.works.find(x => x.id === 'w1'), m = db.materials.find(x => x.id === 'ox');
  m.остаток_г += w.шаги[0].списано; m.остаток_г -= г;
  w.шаги[0].факт_граммы = г; w.шаги[0].списано = г;
  w.себестоимость = Math.round(г * 0.9); w.маржа = w.цена - w.себестоимость;
}

test('удалили работу, на другом устройстве поправили ей цену: работа остаётся, граммы списаны один раз', () => {
  const l = clone(W_BASE), r = clone(W_BASE);
  l.works = []; l.materials[0].остаток_г = 184;            // удаление вернуло 84 г
  r.works[0].цена = 6000; r.works[0].маржа = 5924;         // правка цены
  l._updatedAt = 200; r._updatedAt = 300;
  const out = слить(W_BASE, l, r);
  assert.deepEqual(out.works, r.works);
  assert.equal(остаток(out, 'ox'), 100, 'работа на месте — её 84 г по-прежнему списаны');
});

test('граммы одной строки поправили на обоих устройствах: остаётся наша работа, склад под неё', () => {
  const l = clone(W_BASE), r = clone(W_BASE);
  правьГраммы(l, 100); правьГраммы(r, 120);                // склад: 84 и 64
  l._updatedAt = 200; r._updatedAt = 300;
  const out = слить(W_BASE, l, r);
  assert.deepEqual(out.works, l.works);
  assert.equal(остаток(out, 'ox'), 84, 'было 100 + 84 возвращено − 100 по нашей версии');
});

test('цену поправили тут, граммы там: работа целиком с одной стороны, маржа = цена − себестоимость', () => {
  const l = clone(W_BASE), r = clone(W_BASE);
  l.works[0].цена = 6000; l.works[0].маржа = 5924;
  правьГраммы(r, 100);                                     // склад 84, себестоимость 90
  l._updatedAt = 200; r._updatedAt = 300;
  const out = слить(W_BASE, l, r), w = out.works[0];
  assert.deepEqual(w, l.works[0]);
  assert.equal(w.маржа, w.цена - w.себестоимость);
  assert.equal(остаток(out, 'ox'), 100, 'оставлена версия с 84 г — склад как до правки граммов');
});

test('удалили одну работу на обоих устройствах: граммы возвращаются один раз', () => {
  const l = clone(W_BASE), r = clone(W_BASE);
  l.works = []; l.materials[0].остаток_г = 184;
  r.works = []; r.materials[0].остаток_г = 184;
  l._updatedAt = 200; r._updatedAt = 300;
  const out = слить(W_BASE, l, r);
  assert.deepEqual(out.works, []);
  assert.equal(остаток(out, 'ox'), 184);
});

test('тут списали новой работой, там приход той же краски — оба учтены, как и раньше', () => {
  const l = clone(W_BASE), r = clone(W_BASE);
  const нов = { ...clone(РАБОТА), id: 'w2', шаги: [{ название: 'Краска 6.2', материал_id: 'm2', факт_граммы: 14, оксид_id: null, факт_оксида: 0, списано: 14 }] };
  l.works.push(нов); l.materials[1].остаток_г = 36;
  r.materials[1].остаток_г = 236;                          // +2 упаковки
  l._updatedAt = 200; r._updatedAt = 300;
  const out = слить(W_BASE, l, r);
  assert.deepEqual(out.works.map(w => w.id), ['w1', 'w2']);
  assert.deepEqual(out.works[1], нов);
  assert.equal(остаток(out, 'm2'), 222);
  assert.equal(остаток(out, 'ox'), 100);
});

/* Остаток прижимался к нулю ещё при сложении по разнице, до поправки по работам. Сумма уходит
   в минус, когда обе стороны списали больше, чем было в общей точке, а поправка потом возвращает
   лишнее — и к прижатому нулю прибавлялась вся поправка: на складе появлялись граммы, которых нет. */
test('сумма по разнице ниже нуля, поправка возвращает в плюс — остаток как у оставленной работы', () => {
  const l = clone(W_BASE), r = clone(W_BASE);
  правьГраммы(l, 150);                                    // склад 100 + 84 − 150 = 34
  правьГраммы(r, 180);                                    // склад 100 + 84 − 180 = 4
  l._updatedAt = 200; r._updatedAt = 300;
  // по разнице: 34 + 4 − 100 = −62; поправка: 150 + 180 − 84 − 150 = +96
  const out = слить(W_BASE, l, r);
  assert.deepEqual(out.works, l.works);
  assert.equal(остаток(out, 'ox'), 34, 'было 100 + 84 возвращено − 150 по нашей версии');
});

test('без работ сумма по разнице ниже нуля прижимается к нулю — один раз, в конце', () => {
  const l = clone(W_BASE), r = clone(W_BASE);
  l.materials[1].остаток_г = 10; r.materials[1].остаток_г = 5;   // 10 + 5 − 50 = −35
  l._updatedAt = 200; r._updatedAt = 300;
  assert.equal(остаток(слить(W_BASE, l, r), 'm2'), 0);
});

/* Задание 26: новые поля материала слияние не знает и переносит как есть, поле за полем. */
test('новые поля материала доезжают при слиянии: цена грамма с одного устройства, серия с другого', () => {
  const b = clone(BASE);
  Object.assign(b.materials[0], { серия: '', номер: '6.2', процент: null, цена_г: 892 / 93 });
  const l = clone(b), r = clone(b);
  Object.assign(l.materials[0], { цена_г: 1650 / 186, цена_упаковки: 825, остаток_г: 236 });   // телефон: приход граммами
  Object.assign(r.materials[0], { серия: 'Lumia', название: 'Lumia 6.2 · HS' });                // планшет: сверка
  const m = слить(b, l, r).materials[0];
  assert.deepEqual([m.цена_г, m.цена_упаковки, m.серия, m.название, m.остаток_г], [1650 / 186, 825, 'Lumia', 'Lumia 6.2 · HS', 236]);
  // без общей точки — материал целиком с более свежей стороны, со всеми полями
  const n = слить(null, { ...l, _updatedAt: 300 }, r).materials[0];
  assert.equal(n.цена_г, 1650 / 186);
});
