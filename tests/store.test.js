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

test('пустые разделы создаются; нормы у нового мастера пустые, Варины — только базе с историей до декабря (А6, 15.12)', () => {
  const app = migrated({ materials: [], services: [], works: [] });
  const db = app.run('DB');
  for (const k of ['purchases', 'expenses', 'equipment']) assert.deepEqual(db[k], []);
  assert.deepEqual(db.нормы, []);
  const старая = migrated({ materials: [], services: [], works: [{ id: 'w1', дата: '2026-09-10', услуга_id: 'x', шаги: [], цена: 1000 }] });
  assert.deepEqual(старая.run('DB.нормы.map(n => n.id)'), ['nsh', 'nma', 'nko', 'nme', 'nmo']);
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

/* ==================== Задание 26: материал полями ====================
   Выдуманный склад со всеми формами названий, что бывают у мастеров: серия из справочника, номер слэшем,
   серия, которой в справочнике нет, процент с vol, глосс без процента, прямой пигмент с брендом в скобках,
   пудра и смывка без номера. Цены и остатки условные. */
const ФОРМЫ = [
  mat('f1', 'Helen Seward', 'Краска Lumia 6.2', 'краска', 93, 892, 40),
  mat('f2', 'Helen Seward', 'Краска BB 0.0', 'краска', 93, 910, 39),
  mat('f3', 'OLLIN', 'Краска OLLIN 0/0', 'краска', 51, 579, 224),
  mat('f4', 'Estel', 'Краска Estel Sens 6.11', 'краска', 61, 620, 0),
  mat('f5', 'Estel', 'Краска Estel Blondbar BBC18', 'краска', 61, 620, 93),
  mat('f6', 'Constant Delight', 'Краска CD 0.55', 'краска', 93, 368, 90),
  mat('f7', 'Londa', 'Оксид 3% 10vol • Londa', 'оксид', 1086, 774, 61),
  mat('f8', 'OLLIN', 'Оксид 1% крем-эмульсия · OLLIN', 'оксид', 520, 477, 1175),
  mat('f9', 'Helen Seward', 'Глосс · Helen Seward', 'оксид', 1077, 2139, 572),
  mat('f10', '', 'Прямой пигмент синий (Ollin)', 'краска', 93, 360, 100),
  mat('f11', 'Londa', 'Пудра осветляющая', 'пудра', 1010, 1872, 371),
  mat('f12', 'Hair Sekta', 'Кислотная смывка шаг 1', 'смывка', 500, 925, 373),
  mat('f13', '—', 'Краска 7.1', 'краска', 60, 500, 10),
  mat('f14', 'Kapous', 'Краска 9.1', 'краска', 0, 500, 10),
];
const поля = m => ({ бренд: m.бренд, серия: m.серия, номер: m.номер, процент: m.процент, цена_г: m.цена_г, _сверить: !!m._сверить });

test('миграция на поля: серия, номер, процент, цена грамма, вопрос — по каждой форме названия', () => {
  const app = migrated(emptyDB({ materials: ФОРМЫ }));
  const db = app.run('DB');
  const по = id => поля(db.materials.find(m => m.id === id));
  const ц = (уп, г) => уп / г;
  assert.deepEqual(по('f1'), { бренд: 'Helen Seward', серия: 'Lumia', номер: '6.2', процент: null, цена_г: ц(892, 93), _сверить: false });
  assert.deepEqual(по('f2'), { бренд: 'Helen Seward', серия: 'BB', номер: '0.0', процент: null, цена_г: ц(910, 93), _сверить: false });
  // бренд в названии — не серия; номер слэшем — в канон
  assert.deepEqual(по('f3'), { бренд: 'OLLIN', серия: '', номер: '0.0', процент: null, цена_г: ц(579, 51), _сверить: false });
  // «Sens» в справочнике — написание De Luxe Sense; другое имя молча не ставим — её слово и вопрос
  assert.deepEqual(по('f4'), { бренд: 'Estel', серия: 'Sens', номер: '6.11', процент: null, цена_г: ц(620, 61), _сверить: true });
  assert.deepEqual(по('f5'), { бренд: 'Estel', серия: 'Blondbar', номер: 'BBC18', процент: null, цена_г: ц(620, 61), _сверить: true });
  assert.deepEqual(по('f6'), { бренд: 'Constant Delight', серия: 'CD', номер: '0.55', процент: null, цена_г: ц(368, 93), _сверить: true });
  assert.deepEqual(по('f7'), { бренд: 'Londa', серия: '', номер: '', процент: 3, цена_г: ц(774, 1086), _сверить: false });
  assert.deepEqual(по('f8'), { бренд: 'OLLIN', серия: 'крем-эмульсия', номер: '', процент: 1, цена_г: ц(477, 520), _сверить: true });
  // глосс — окислитель без процента: «Глосс» серией, вопрос
  assert.deepEqual(по('f9'), { бренд: 'Helen Seward', серия: 'Глосс', номер: '', процент: null, цена_г: ц(2139, 1077), _сверить: true });
  // прямой пигмент: без номера и серии, бренд из скобок, без вопроса
  assert.deepEqual(по('f10'), { бренд: 'Ollin', серия: '', номер: '', процент: null, цена_г: ц(360, 93), _сверить: false });
  assert.deepEqual(по('f11'), { бренд: 'Londa', серия: '', номер: '', процент: null, цена_г: ц(1872, 1010), _сверить: false });
  assert.deepEqual(по('f12'), { бренд: 'Hair Sekta', серия: '', номер: '', процент: null, цена_г: ц(925, 500), _сверить: false });
  // бренда нет у краски — вопрос; нетто 0 — цены грамма нет, вопрос
  assert.deepEqual(по('f13'), { бренд: '', серия: '', номер: '7.1', процент: null, цена_г: ц(500, 60), _сверить: true });
  assert.deepEqual(по('f14'), { бренд: 'Kapous', серия: '', номер: '9.1', процент: null, цена_г: null, _сверить: true });
  assert.equal(db._сверка_склада, true);
  assert.equal(app.run('нужнаСверкаСклада()'), true);
});

test('миграция на поля: «Оксид 20vol» — процент по vol; серия со склада, уже сверенная, — без вопроса', () => {
  const app = migrated(emptyDB({ materials: [
    mat('o1', 'Londa', 'Оксид 20vol · Londa', 'оксид', 1000, 700),
    { ...mat('p1', 'Estel', 'Princess 7.1 · Estel', 'краска', 61, 620), серия: 'Princess', номер: '7.1', процент: null, цена_г: 620 / 61 },
    mat('p2', 'Estel', 'Краска Estel Princess 0.66', 'краска', 61, 620),
  ] }));
  assert.equal(app.run('mById("o1").процент'), 6);
  assert.deepEqual([app.run('mById("p2").серия'), app.run('!!mById("p2")._сверить')], ['Princess', false]);
});

test('миграция на поля: остатки, цена упаковки и названия не меняются; второй прогон ничего не меняет', () => {
  const app = migrated(emptyDB({ materials: ФОРМЫ }));
  const db = app.run('DB');
  assert.deepEqual(db.materials.map(m => [m.id, m.остаток_г, m.цена_упаковки, m.нетто_г, m.название]),
    ФОРМЫ.map(m => [m.id, m.остаток_г, m.цена_упаковки, m.нетто_г, m.название]));
  const до = app.run('JSON.stringify(DB)');
  app.run('мигрируй()');
  assert.equal(app.run('JSON.stringify(DB)'), до);
});

test('стоимость склада до и после миграции одна: Σ остаток × цена упаковки / нетто = Σ остаток × цена_г', () => {
  const app = migrated(emptyDB({ materials: ФОРМЫ.filter(m => m.нетто_г > 0) }));
  const после = app.run('DB.materials.reduce((s,m)=>s+m.остаток_г*m.цена_г,0)');
  const до = ФОРМЫ.filter(m => m.нетто_г > 0).reduce((s, m) => s + m.остаток_г * m.цена_упаковки / m.нетто_г, 0);
  assert.ok(Math.abs(после - до) < 1e-6, до + ' ≠ ' + после);
  assert.equal(app.run('DB.materials.reduce((s,m)=>s+m.остаток_г*gpr(m),0)'), после);
});

test('gpr: цена_г, если есть; без неё — цена упаковки / нетто, как раньше', () => {
  const app = loadApp(emptyDB());
  assert.equal(app.run('gpr(__arg)', { цена_г: 8.5, цена_упаковки: 892, нетто_г: 93 }), 8.5);
  assert.equal(app.run('gpr(__arg)', { цена_упаковки: 930, нетто_г: 93 }), 10);
  // цена_г null (неизвестна) — по-старому
  assert.equal(app.run('gpr(__arg)', { цена_г: null, цена_упаковки: 930, нетто_г: 93 }), 10);
});

test('сборка 35 поменяла цену упаковки (второе устройство, обмен) — цена грамма пересчитывается от неё', () => {
  const app = migrated(emptyDB({ materials: [mat('l62', 'Helen Seward', 'Краска Lumia 6.2', 'краска', 93, 892)] }));
  app.run('mById("l62").цена_упаковки = 950; мигрируй()');
  assert.equal(app.run('mById("l62").цена_г'), 950 / 93);
});

test('название из полей: серия и номер, бренд через « · », если его нет в тексте', () => {
  const app = loadApp(emptyDB());
  const н = (m, имя) => app.run('названиеМатериала(__arg.m, __arg.и)', { m, и: имя });
  const м = (тип, бренд, серия, номер, процент, название) => ({ тип, бренд, серия, номер, процент, название });
  assert.equal(н(м('краска', 'Helen Seward', 'Lumia', '6.2', null)), 'Lumia 6.2 · Helen Seward');
  assert.equal(н(м('краска', 'Helen Seward', 'BB', '0.0', null)), 'BB 0.0 · Helen Seward');
  assert.equal(н(м('краска', 'OLLIN', '', '0.0', null)), 'OLLIN 0.0');
  assert.equal(н(м('оксид', 'Londa', '', '', 3)), 'Оксид 3% · Londa');
  assert.equal(н(м('оксид', 'OLLIN', 'крем-эмульсия', '', 1)), 'Оксид 1% крем-эмульсия · OLLIN');   // процент сразу за «Оксид»
  assert.equal(н(м('оксид', 'Helen Seward', 'Глосс', '', null)), 'Глосс · Helen Seward');
  assert.equal(н(м('оксид', 'Helen Seward', '', '', 1.5)), 'Оксид 1.5% · Helen Seward');
  // без номера — как ввёл человек; из сохранённого названия бренд в конце не задваивается
  assert.equal(н(м('пудра', 'Londa', '', '', null), 'Пудра осветляющая'), 'Пудра осветляющая · Londa');
  assert.equal(н(м('пудра', 'Londa', '', '', null, 'Пудра осветляющая · Londa')), 'Пудра осветляющая · Londa');
  assert.equal(н(м('краска', 'Ollin', '', '', null, 'Прямой пигмент синий (Ollin)')), 'Прямой пигмент синий (Ollin)');
  assert.equal(н(м('краска', '', '', '7.1', null)), '7.1');
  assert.equal(app.run('основаНазвания(__arg)', м('краска', 'Helen Seward', 'Lumia', '6.2', null)), 'Lumia 6.2');
});

test('сверка склада: блоки по бренду, серии и типу, с вопросами — первыми; «Готово» снимает вопросы и собирает названия', () => {
  const app = migrated(emptyDB({ materials: ФОРМЫ }));
  const бл = app.run('блокиСверки(DB.materials).map(g=>[g.бренд, g.серия, g.тип, g.вопрос, g.ms.length])');
  const первыйБезВопроса = бл.findIndex(g => !g[3]);
  assert.ok(бл.slice(первыйБезВопроса).every(g => !g[3]), 'блоки с вопросами — все наверху');
  assert.deepEqual(бл.find(g => g[1] === 'Lumia'), ['Helen Seward', 'Lumia', 'краска', false, 1]);
  assert.deepEqual(бл.find(g => g[1] === 'Sens'), ['Estel', 'Sens', 'краска', true, 1]);
  app.run('сверкаЗакрыть(DB.materials); DB._сверка_склада=false');
  assert.equal(app.run('нужнаСверкаСклада()'), false);
  const имена = app.run('Object.fromEntries(DB.materials.map(m=>[m.id, m.название]))');
  assert.equal(имена.f1, 'Lumia 6.2 · Helen Seward');
  assert.equal(имена.f3, 'OLLIN 0.0');
  assert.equal(имена.f4, 'Sens 6.11 · Estel');
  assert.equal(имена.f7, 'Оксид 3% · Londa');
  assert.equal(имена.f9, 'Глосс · Helen Seward');
  assert.equal(имена.f10, 'Прямой пигмент синий (Ollin)');
  assert.equal(имена.f12, 'Кислотная смывка шаг 1 · Hair Sekta');
  // после «Готово» миграции делать нечего, экран больше не нужен
  app.run('мигрируй()');
  assert.equal(app.run('нужнаСверкаСклада()'), false);
});

test('пустая база и склад, заведённый уже полями, — экрана сверки нет', () => {
  assert.equal(migrated(emptyDB()).run('нужнаСверкаСклада()'), false);
  const app = migrated(emptyDB({ materials: [{ ...mat('a', 'Londa', 'Оксид 3% · Londa', 'оксид', 1000, 700), серия: '', номер: '', процент: 3, цена_г: 0.7 }] }));
  assert.equal(app.run('нужнаСверкаСклада()'), false);
});

/* ===== Задание 27: словарь мастера ===== */
test('словарь в базе: миграция заводит пустой, слово — в нормальную запись, повтор слова — последнее', () => {
  const a = loadApp(emptyDB({ materials: MATERIALS }));
  a.run('мигрируй()');
  assert.deepEqual(a.run('DB.словарь'), []);
  a.setDB(emptyDB({ materials: MATERIALS, словарь: [
    { id: 'd1', слово: 'Ш.', материал_id: 'shp' },
    { id: 'd2', слово: 'ш', материал_id: 'l62' },
    { id: 'd3', слово: '  BBS18 ', материал_id: 'l62' },
    { id: 'd4', слово: '', материал_id: 'shp' },
  ] }));
  a.run('мигрируй()');
  const после = a.run('DB.словарь');
  assert.deepEqual(после, [{ id: 'd2', слово: 'ш', материал_id: 'l62' }, { id: 'd3', слово: 'bbs18', материал_id: 'l62' }]);
  a.run('мигрируй()');
  assert.deepEqual(a.run('DB.словарь'), после, 'второй раз ничего не меняет');
});

test('словарь: схема записи и битое имя поля чинится, как у остальных списков', () => {
  const a = loadApp(emptyDB());
  assert.deepEqual(a.run('ПОЛЯ_ЗАПИСЕЙ.слово'), ['id', 'слово', 'материал_id']);
  assert.ok(a.run("SYNC_LISTS.includes('словарь')"), 'обмен сливает словарь по id');
  const app = migrated(emptyDB({ materials: MATERIALS, словарь: [{ id: 'd1', ['сло' + Б + 'о']: 'ш', материал_id: 'shp' }] }));
  assert.deepEqual(app.run('DB.словарь'), [{ id: 'd1', слово: 'ш', материал_id: 'shp' }]);
});
