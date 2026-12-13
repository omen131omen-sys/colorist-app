/* Цех «Хранилище»: миграции старых форматов + порядок материалов на складе. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, MATERIALS, emptyDB, mat } = require('./helpers');

function migrated(db) {
  const app = loadApp(db);
  app.run('мигрируй()');
  return app;
}

/* Граница маржи (DB._маржа_с): у кого есть работы раньше 1 сентября 2026 (Варя: август внесён
   задним числом без себестоимости) — граница 1 сентября, у остальных её нет. */
const раб = (id, дата) => ({ id, дата, услуга_id: 'нет', услуга_назв: 'Тонирование', цена: 3000, шаги: [], нормы: [] });

test('граница маржи: база с августовской работой получает 1 сентября, августовская работа без маржи', () => {
  const app = migrated(emptyDB({ works: [раб('w1', '2026-08-20'), раб('w2', '2026-11-05')] }));
  assert.equal(app.run('DB._маржа_с'), '2026-09-01');
  assert.deepEqual(app.run('DB.works.map(margCounted)'), [false, true]);
});

test('граница маржи: пустая и новая база — null, считаются все работы, даже ранние', () => {
  const пусто = migrated(emptyDB());
  assert.equal(пусто.run('DB._маржа_с'), null);
  const нов = migrated(emptyDB({ works: [раб('w1', '2026-10-01')] }));
  assert.equal(нов.run('DB._маржа_с'), null);
  // перенёс историю уже после миграции — граница не появляется сама: она ставится один раз
  нов.run('DB.works.push(__arg)', раб('w0', '2026-03-15'));
  нов.run('мигрируй()');
  assert.equal(нов.run('DB._маржа_с'), null);
  assert.deepEqual(нов.run('DB.works.map(margCounted)'), [true, true]);
});

test('граница маржи: ставится до шага сентябрьских норм — август норм не получает', () => {
  const w = (id, дата) => ({ ...раб(id, дата), услуга_id: 's1', нормы: undefined });
  const app = migrated(emptyDB({ services: [{ id: 's1', название: 'Тонирование', цена_от: 3000 }],
    works: [w('w1', '2026-08-20'), w('w2', '2026-09-03')] }));
  assert.equal((app.run('DB.works[0].нормы') || []).length, 0);
  assert.ok(app.run('DB.works[1].нормы').length > 0);
});

test('граница маржи: шаг идемпотентен', () => {
  const app = migrated(emptyDB({ works: [раб('w1', '2026-08-20')] }));
  const db1 = app.run('JSON.stringify(DB)');
  app.run('мигрируй()');
  assert.equal(app.run('JSON.stringify(DB)'), db1);
  // копия, где граница уже стоит (или снята), миграцией не перетирается
  const снята = migrated(emptyDB({ _маржа1: 1, _маржа_с: null, works: [раб('w1', '2026-08-20')] }));
  assert.equal(снята.run('DB._маржа_с'), null);
});

test('пустые разделы создаются, нормы — по умолчанию', () => {
  const app = migrated({ materials: [], services: [], works: [] });
  const db = app.run('DB');
  for (const k of ['purchases', 'expenses', 'equipment']) assert.deepEqual(db[k], []);
  assert.deepEqual(db.нормы.map(n => n.id), ['nsh', 'nma', 'nko', 'nme', 'nmo']);
});

test('услуги: одна цена → вилка, рецепт удаляется', () => {
  const app = migrated(emptyDB({ services: [{ id: 's1', название: 'Консультация', цена: 500, формула: 'x' }] }));
  const s = app.run('DB.services[0]');
  assert.equal(s.цена_от, 500);
  assert.equal(s.цена_до, 0);
  assert.ok(!('цена' in s) && !('формула' in s));
});

test('типовой расход раскладывается по названию услуги, у модели — без общих', () => {
  const app = migrated(emptyDB({ services: [
    { id: 's1', название: 'Тонирование', цена_от: 3000 },
    { id: 's2', название: 'Модель', цена_от: 0 },
  ] }));
  const [тон, мод] = app.run('DB.services');
  assert.deepEqual(тон.нормы, [{ id: 'nsh', кол: 20 }, { id: 'nma', кол: 10 }, { id: 'nko', кол: 10 }]);
  assert.deepEqual(мод.нормы, [{ id: 'nmo', кол: 1 }]);
  assert.equal(мод.без_общих, true);
});

test('оксидам дописывается бренд, повторно не дублируется', () => {
  const app = migrated(emptyDB({ materials: [mat('o', 'Londa', 'Оксид 3%', 'оксид', 1000, 700)] }));
  assert.equal(app.run('DB.materials[0].название'), 'Оксид 3% · Londa');
  app.run('мигрируй()');
  assert.equal(app.run('DB.materials[0].название'), 'Оксид 3% · Londa');
});

test('«обед» из прочего переезжает в еду', () => {
  const app = migrated(emptyDB({ expenses: [{ id: 'e', категория: 'прочее', заметка: 'обед', сумма: 300, дата: '2026-09-01' }] }));
  assert.equal(app.run('DB.expenses[0].категория'), 'еда');
});

test('миграция идемпотентна: второй прогон ничего не меняет', () => {
  const app = migrated(emptyDB({ materials: MATERIALS, services: [{ id: 's', название: 'Сложное окрашивание', цена: 9000 }] }));
  const once = app.run('DB');
  app.run('мигрируй()');
  assert.deepEqual(app.run('DB'), once);
});

test('штучный склад убран: pieces — пустой (откат на сборку 33 читает его), штучные у работ снимаются', () => {
  const app = migrated(emptyDB({ pieces: [{ id: 'p1', название: 'Перчатки', остаток_шт: 3, цена_за_штуку: 10 }],
    materials: [mat('m', 'Londa', 'Краска 7.0', 'краска', 56, 400, 80)],
    works: [{ id: 'w', дата: '2026-10-05', услуга_id: 's', услуга_назв: 'Тонирование', цена: 3000,
      шаги: [{ материал_id: 'm', факт_граммы: 30, списано: 30 }], штучные: [], нормы: [], себестоимость: 214, маржа: 2786 }] }));
  const db = app.run('DB');
  // ключ остаётся, но пустой: «Отчёт» сборки 33 делает DB.pieces.reduce(...) и без ключа падает
  assert.deepEqual(db.pieces, []);
  assert.ok(!('штучные' in db.works[0]));
  // остальное не тронуто: остаток и себестоимость как были
  assert.equal(db.materials[0].остаток_г, 80);
  assert.equal(db.works[0].себестоимость, 214);
  app.run('мигрируй()');
  assert.deepEqual(app.run('DB'), db);
});

test('pieces: нет ключа или не список — заводится пустой; новая база тоже с пустым', () => {
  assert.deepEqual(migrated(emptyDB()).run('DB').pieces, []);
  assert.deepEqual(migrated(emptyDB({ pieces: null })).run('DB').pieces, []);
  assert.deepEqual(loadApp(emptyDB()).run('seed()').pieces, []);
});

// На складе sortMats вызывается для каждой группы типа отдельно — так и проверяем.
const sorted = (app, тип) => app.run('sortMats(DB.materials.filter(m=>m.тип===__arg)).map(m=>m.id)', тип);

test('склад: краски от светлых к тёмным, тон как строка, корректоры 0.xx в конце', () => {
  const app = loadApp(emptyDB({ materials: MATERIALS }));
  // 9.2 < 9.23 (тон как строка); одинаковый код — по названию (BB раньше Lumia)
  assert.deepEqual(sorted(app, 'краска'), ['l1012', 'l92', 'l923', 'bb62', 'l62', 'l621', 'e066']);
});

test('склад: оксиды по проценту от слабого к сильному, равные — по названию', () => {
  const app = loadApp(emptyDB({ materials: MATERIALS }));
  assert.deepEqual(sorted(app, 'оксид'), ['ox15', 'ox6h', 'ox6l']);
});

test('общий список: оксид «1.5%» — после всех красок, даже краски уровня 1', () => {
  // _matCode видит в «Оксид 1.5%» код «1.5»; без порядка типов оксид вставал к краскам первого уровня
  const app = loadApp(emptyDB({ materials: [...MATERIALS, mat('k10', 'Londa', 'Краска 1.0', 'краска', 56, 400)] }));
  const все = app.run('sortMats(DB.materials).map(m=>m.тип+":"+m.id)');
  const последняяКраска = все.map(x => x.startsWith('краска:')).lastIndexOf(true);
  assert.ok(все.indexOf('оксид:ox15') > последняяКраска, все.join(' '));
  // порядок типов — как группы Склада
  const типы = [...new Set(все.map(x => x.split(':')[0]))];
  assert.deepEqual(типы, ['краска', 'оксид', 'пудра', 'уход']);
});

/* ===== Битые имена полей =====
   Сервер до 12.12 склеивал куски тела запроса строками и рвал двухбайтовую букву на стыке: вместо неё
   в имени ключа — два U+FFFD. Так в данных Вари остались «фак??_оксида» у шага работы и «сум??а» у траты. */
const Б = '\uFFFD\uFFFD';

test('битое имя поля чинится: шаг работы — факт_оксида, трата — сумма; значения сохраняются', () => {
  const app = migrated(emptyDB({
    works: [{ id: 'w', дата: '2026-11-20', услуга_id: 's', услуга_назв: 'Тонирование', цена: 3000, нормы: [],
      шаги: [{ название: '', материал_id: 'm', факт_граммы: 30, оксид_id: null, ['фак' + Б + '_оксида']: 0, списано: 30 }],
      себестоимость: 214, маржа: 2786 }],
    expenses: [{ id: 'e', дата: '2026-11-21', категория: 'материалы', ['сум' + Б + 'а']: 892, заметка: 'Lumia 6.2' }],
  }));
  const db = app.run('DB');
  assert.deepEqual(db.works[0].шаги[0], { название: '', материал_id: 'm', факт_граммы: 30, оксид_id: null, факт_оксида: 0, списано: 30 });
  assert.equal(db.expenses[0].сумма, 892);
  assert.ok(!Object.keys(db.expenses[0]).some(k => k.includes('\uFFFD')));
  // трата снова считается: в отчёте за месяц — 892, а не ноль
  assert.equal(app.run('DB.expenses.reduce((s,e)=>s+(e.сумма||0),0)'), 892);
});

test('битое имя без однозначной пары остаётся как есть', () => {
  const app = migrated(emptyDB({
    services: [{ id: 's', название: 'Тон', время_мин: 60,
      ['цена_' + Б + Б]: 3000,          // «цена_??» — подходят и цена_от, и цена_до: не угадываем
      ['вре' + Б + 'я_мин']: 90,         // «время_мин» уже есть — битый дубль не трогаем
      ['время_' + Б + Б]: 120 }],         // а «время_??» — только время_до: чинится в той же записи
    expenses: [{ id: 'e', дата: '2026-11-21', категория: 'прочее', сумма: 100,
      ['не' + Б + 'вестное']: 1,          // такого поля у траты нет
      ['сум' + '\uFFFD' + 'а']: 7,       // одиночный U+FFFD — не пара, ни с чем не сходится
      заметка: 'рис' + Б + 'нок' }],      // значения-строки не трогаем
  }));
  const s = app.run('DB.services[0]');
  assert.equal(s['цена_' + Б + Б], 3000);
  assert.equal(s.время_мин, 60);
  assert.equal(s['вре' + Б + 'я_мин'], 90);
  assert.equal(s.время_до, 120);
  assert.ok(!(('время_' + Б + Б) in s));
  const e = app.run('DB.expenses[0]');
  assert.equal(e['не' + Б + 'вестное'], 1);
  assert.equal(e['сум\uFFFDа'], 7);
  assert.equal(e.сумма, 100);
  assert.equal(e.заметка, 'рис' + Б + 'нок');
});

test('битые имена: нормы услуги и снимок норм в работе, справочник норм, оборудование, поставщики', () => {
  const app = migrated(emptyDB({
    services: [{ id: 's', название: 'Тон', цена_от: 3000, цена_до: 0, нормы: [{ id: 'nsh', ['ко' + Б]: 20 }] }],
    works: [{ id: 'w', дата: '2026-11-20', услуга_id: 's', услуга_назв: 'Тон', цена: 3000, шаги: [],
      нормы: [{ норма_id: 'nsh', название: 'Шампунь', ед: 'г', кол: 20, цена: 1.63, ['наки' + Б + 'ка']: 0 }] }],
    нормы: [{ id: 'nx', название: 'Мелочь', ед: 'раб', цена: 161, накидка: 10, ['вс' + Б + 'м']: true }],
    equipment: [{ id: 'q', название: 'Фен', ['кол_в' + Б]: 1, цена: 9000, дата: '2026-11-01' }],
    поставщики: [{ id: 'sp', название: 'Склад', бренды: ['Londa'], канал: 'tg', ['конт' + Б + 'кт']: '@x' }],
  }));
  const db = app.run('DB');
  assert.deepEqual(db.services[0].нормы[0], { id: 'nsh', кол: 20 });
  assert.equal(db.works[0].нормы[0].накидка, 0);
  assert.equal(db.нормы[0].всем, true);
  assert.equal(db.equipment[0].кол_во, 1);
  assert.equal(db.поставщики[0].контакт, '@x');
});

test('битые имена: повторный прогон ничего не меняет', () => {
  const app = migrated(emptyDB({
    works: [{ id: 'w', дата: '2026-11-20', услуга_id: 's', услуга_назв: 'Тон', цена: 3000, нормы: [],
      шаги: [{ материал_id: 'm', факт_граммы: 30, ['фак' + Б + '_оксида']: 0 }] }],
    expenses: [{ id: 'e', дата: '2026-11-21', категория: 'материалы', ['сум' + Б + 'а']: 892,
      ['не' + Б + 'вестное']: 1 }],
  }));
  const once = app.run('DB');
  assert.equal(once.expenses[0].сумма, 892);
  assert.equal(once.works[0].шаги[0].факт_оксида, 0);
  app.run('мигрируй()');
  assert.deepEqual(app.run('DB'), once);
});
