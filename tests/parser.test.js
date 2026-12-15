/* Цех «Распознавание»: формулы DIKIDI и списки покупок. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, MATERIALS, emptyDB, mat } = require('./helpers');

const app = loadApp(emptyDB({ materials: MATERIALS }));
const formula = t => app.run('parseFormulaText(__arg, DB.materials)', t)
  .map(l => ({ id: l.материал_id, г: l.граммы, канд: l.кандидаты }));
const incoming = t => app.run('parseIncomingText(__arg, DB.materials)', t)
  .map(r => ({ id: r.материал_id, уп: r.уп, г: r.граммы, сумма: r.сумма, канд: r.кандидаты }));

test('формула из DIKIDI: краски по коду, оксид по проценту, граммы в скобках', () => {
  assert.deepEqual(formula('9.23 (5гр) + 6.21 (20 гр) + 1,5% (60гр)'), [
    { id: 'l923', г: 5, канд: null },
    { id: 'l621', г: 20, канд: null },
    { id: 'ox15', г: 60, канд: null },
  ]);
});

test('код оттенка сравнивается точно: 9.2 ≠ 9.23, 10.2 ≠ 10.12', () => {
  assert.equal(formula('9.2 (10гр)')[0].id, 'l92');
  assert.deepEqual(formula('10.2 (20гр)'), [{ id: null, г: 20, канд: null }]);
});

test('один код у разных серий — кандидаты, подсказка в тексте выбирает', () => {
  assert.deepEqual(formula('6.2 (20гр)')[0], { id: null, г: 20, канд: ['l62', 'bb62'] });
  assert.equal(formula('BB 6.2 20гр')[0].id, 'bb62');        // серия как на складе
  assert.equal(formula('люмиа 6.2 15г')[0].id, 'l62');       // написание серии из справочника
  // «вв» — написание её же серии BB со склада: значит BB и без бренда в строке (как «bb»)
  assert.equal(formula('вв 6.2 20гр')[0].id, 'bb62');
  assert.equal(formula('хелен вв 6.2 20гр')[0].id, 'bb62');
});

test('десятичная запятая и граммы голым числом в конце', () => {
  assert.deepEqual(formula('bb 6,2 30'), [{ id: 'bb62', г: 30, канд: null }]);
});

test('оксид одного процента у двух брендов — уточнение по бренду', () => {
  assert.deepEqual(formula('6% (30гр)')[0].канд, ['ox6h', 'ox6l']);
  assert.equal(formula('лонда 6% 30')[0].id, 'ox6l');
});

test('пудра и уход распознаются по словам', () => {
  assert.equal(formula('пудра 40гр')[0].id, 'pwd');
  assert.equal(formula('шампунь 10')[0].id, 'shp');
});

test('разделители: плюс, перевод строки, точка с запятой', () => {
  assert.equal(formula('9.2 10гр\n6.21 5гр; 1,5% 30гр').length, 3);
});

test('больше 8 кандидатов — это шум, строка считается нераспознанной', () => {
  const many = Array.from({ length: 9 }, (_, i) => mat('x' + i, 'Бренд' + i, 'Краска 7.1', 'краска', 60, 500));
  const a = loadApp(emptyDB({ materials: many }));
  const [l] = a.run('parseFormulaText("7.1 (30гр)", DB.materials)');
  assert.equal(l.материал_id, null);
  assert.equal(l.кандидаты, null);
});

test('приход списком: упаковки, сумма, граммы из карточки', () => {
  assert.deepEqual(incoming('Lumia 6.2 — 2 шт — 1240'), [
    { id: 'l62', уп: 2, г: 186, сумма: 1240, канд: null },
  ]);
  assert.deepEqual(incoming('пудра х2 1800'), [
    { id: 'pwd', уп: 2, г: 1000, сумма: 1800, канд: null },
  ]);
});

test('приход списком: число упаковок выводится из суммы, если делится почти ровно', () => {
  // учёт граммами: сумма делится на цену упаковки почти ровно — столько тюбиков и взяли, в граммах
  assert.equal(incoming('Lumia 9.23 1784')[0].г, 186);   // 2 × 892 → 2 × 93 г
  assert.equal(incoming('Lumia 9.23 1000')[0].г, 93);    // не делится — как в прошлый приход, иначе нетто
  assert.deepEqual(incoming('Lumia 9.23 186 г 1650')[0], { id: 'l923', уп: null, г: 186, сумма: 1650, канд: null });   // граммы из строки
});

/* ===== Бренд в строке =====
   Единственный материал с таким кодом ещё не значит «тот самый»: «Estel 6.0» при одной Lumia 6.0
   на складе — другая краска. Строка ждёт выбора руками, кандидат — в начале списка. */
const СКЛАД_6 = [...MATERIALS, mat('l60', 'Helen Seward', 'Краска Lumia 6.0', 'краска', 93, 892)];
const бренд = loadApp(emptyDB({ materials: СКЛАД_6 }));
const приход6 = t => бренд.run('parseIncomingText(__arg, DB.materials)', t)
  .map(r => ({ id: r.материал_id, канд: r.кандидаты, бренд: r.бренд, г: r.граммы }));
const формула6 = t => бренд.run('parseFormulaText(__arg, DB.materials)', t)
  .map(l => ({ id: l.материал_id, канд: l.кандидаты, бренд: l.бренд, г: l.граммы }));

test('бренд в строке не тот, что у единственного кандидата, — не подставляем', () => {
  assert.deepEqual(приход6('Estel 6.0 2 шт 900'), [{ id: null, канд: ['l60'], бренд: 'estel', г: null }]);
  // «Londa» есть на складе (оксид 6%), но у единственного оксида 1.5% бренд другой
  assert.deepEqual(приход6('Londa 1.5% 1 уп 600'), [{ id: null, канд: ['ox15'], бренд: 'londa', г: null }]);
  assert.deepEqual(формула6('Estel 6.0 (30гр) + 1,5% (45гр)'), [
    { id: null, канд: ['l60'], бренд: 'estel', г: 30 },
    { id: 'ox15', канд: null, бренд: null, г: 45 },
  ]);
});

test('латинское слово, которого нет на складе, — чужой бренд', () => {
  assert.deepEqual(приход6('Igora 6.0 1 шт 700'), [{ id: null, канд: ['l60'], бренд: 'igora', г: null }]);
});

test('свой бренд и слова не про бренд выбор не ломают', () => {
  assert.equal(приход6('Lumia 6.0 1 шт 892')[0].id, 'l60');
  assert.deepEqual(формула6('краска 6.0 корни 30гр').map(l => [l.id, l.г]), [['l60', 30]]);
  assert.equal(формула6('6.0 длина 20гр')[0].id, 'l60');
});

test('приход списком: неоднозначная позиция не достраивается', () => {
  assert.deepEqual(incoming('Оксид 6% 1 уп 450'), [
    { id: null, уп: 1, г: null, сумма: 450, канд: ['ox6h', 'ox6l'] },
  ]);
});

/* Образец в пустом поле «Прихода списком» берётся из кода (ОБРАЗЕЦ_ПРИХОДА, stock.js): кто перепишет
   образец или парсер, увидит здесь, если строку, которую мы сами показываем, уже не разобрать. */
test('образец прихода списком разбирается целиком: «·», «уп», «₽»', () => {
  // один оксид 6% на складе — чтобы строка оксида встала сама, а не ждала выбора между брендами
  const a = loadApp(emptyDB({ materials: MATERIALS.filter(m => m.id !== 'ox6l') }));
  const образец = a.run('ОБРАЗЕЦ_ПРИХОДА');
  // учёт граммами (15.12): в образце граммы, не упаковки
  assert.deepEqual(образец.split('\n'), ['Lumia 6.2 · 186 г · 1240 ₽', 'Оксид 6% · 1000 г · 450 ₽', 'Пудра · 500 г · 1800 ₽']);
  const строки = a.run('parseIncomingText(ОБРАЗЕЦ_ПРИХОДА, DB.materials)')
    .map(r => ({ id: r.материал_id, уп: r.уп, г: r.граммы, сумма: r.сумма, канд: r.кандидаты, бренд: r.бренд }));
  assert.deepEqual(строки, [
    { id: 'l62', уп: null, г: 186, сумма: 1240, канд: null, бренд: null },
    { id: 'ox6h', уп: null, г: 1000, сумма: 450, канд: null, бренд: null },
    { id: 'pwd', уп: null, г: 500, сумма: 1800, канд: null, бренд: null },
  ]);
});

/* ===== Задание 19: строки из отчёта тестирования сборки 34 (13.12) ===== */
const СКЛАД_19 = [
  mat('l71', 'Helen Seward', 'Краска Lumia 7.1', 'краска', 93, 892),
  mat('lo71', 'Londa', 'Краска Londa 7.1', 'краска', 56, 500),
  mat('so80', 'Matrix', 'Краска SoColor 8.0', 'краска', 84, 700),
  mat('so90', 'Matrix', 'Краска SoColor 9.0', 'краска', 84, 700),
  mat('ox6h', 'Helen Seward', 'Оксид 6% · Helen Seward', 'оксид', 1050, 900),
  mat('ox6m', 'Matrix', 'Оксид 6% · Matrix', 'оксид', 1050, 650),
  mat('ox9h', 'Helen Seward', 'Оксид 9% · Helen Seward', 'оксид', 1050, 900),
  mat('e60', 'Estel', 'Краска Estel Sens 6.0', 'краска', 56, 400),
  mat('lo60', 'Londa', 'Краска Londa 6.0', 'краска', 56, 500),
  mat('m60', 'Matrix', 'Краска SoColor 6.0', 'краска', 84, 700),
];
const ф19 = loadApp(emptyDB({ materials: СКЛАД_19 }));
const формула19 = t => ф19.run('parseFormulaText(__arg, DB.materials)', t)
  .map(l => ({ id: l.материал_id, г: l.граммы, raw: l.raw }));

test('формула: «7/1 (30)» — номер 7.1 и граммы в скобках без единицы', () => {
  assert.deepEqual(формула19('Lumia 7/1 (30) + 9% (45)').map(l => [l.id, l.г]), [['l71', 30], ['ox9h', 45]]);
  assert.deepEqual(формула19('7/1 (30) + 6% (45)').map(l => [l.raw, l.г]), [['7/1 (30)', 30], ['6% (45)', 45]]);
  assert.deepEqual(формула19('Igora 9% (60)').map(l => l.г), [60]);
  assert.deepEqual(формула19('Londa 7/1 30').map(l => [l.id, l.г]), [['lo71', 30]]);
  assert.deepEqual(формула19('Lumia 7-1 (20)').map(l => [l.id, l.г]), [['l71', 20]]);
});

test('формула: граммы словом «грамм» и «г.»', () => {
  assert.deepEqual(формула19('SoColor 8.0 25 грамм\nSoColor 9.0 15 грамм\nMatrix оксид 6% 60 грамм').map(l => [l.id, l.г]),
    [['so80', 25], ['so90', 15], ['ox6m', 60]]);
  assert.deepEqual(формула19('Lumia 7.1 30 г.').map(l => [l.id, l.г]), [['l71', 30]]);
  assert.deepEqual(формула19('Lumia 7.1 30 граммов').map(l => [l.id, l.г]), [['l71', 30]]);
});

test('формула: строка с 0 г или без материала — не готова, с минусом — своя причина', () => {
  const ст = l => ф19.run('строкаФормулыНеГотова(__arg)', l);
  assert.equal(ст({ материал_id: 'l71', граммы: 30 }), '');
  assert.equal(ст({ материал_id: 'l71', граммы: 0 }), 'нет граммов');
  assert.equal(ст({ материал_id: 'l71', граммы: -10 }), 'не может быть меньше нуля');
  assert.equal(ст({ материал_id: null, граммы: 30 }), 'материал');
  // «распознана ✓» только когда все строки готовы: «грамм» раньше давал 0 г у трёх «зелёных» строк
  const неготовых = ф19.run('parseFormulaText(__arg, DB.materials).filter(строкаФормулыНеГотова).length',
    'SoColor 8.0 25 грамм\nSoColor 9.0\nMatrix оксид 6% 60 грамм');
  assert.equal(неготовых, 1);
});

test('чужой бренд при нескольких кандидатах — тот же признак, что при одном', () => {
  const r = ф19.run('parseIncomingText(__arg, DB.materials)', 'Igora 6.0 1 уп 740 ₽')[0];
  assert.deepEqual([r.материал_id, r.кандидаты, r.бренд], [null, ['e60', 'lo60', 'm60'], 'igora']);
  const k = ф19.run('parseIncomingText(__arg, DB.materials)', 'Kapous Magic Keratin 7.1 1 уп 300')[0];
  assert.deepEqual([k.материал_id, k.бренд], [null, 'kapous']);
  // подпись над выбором: все бренды кандидатов
  assert.equal(ф19.run('подписьЧужогоБренда(parseIncomingText(__arg, DB.materials)[0])', 'Igora 6.0 1 уп 740 ₽'),
    'в строке «Igora», на складе — Estel, Londa, Matrix');
  // свой бренд среди кандидатов — выбор сужается, как раньше
  assert.equal(ф19.run('parseIncomingText(__arg, DB.materials)[0].материал_id', 'Londa 6.0 1 уп 500'), 'lo60');
});

test('новый материал из строки прихода: название без количества и суммы, бренд, если узнан', () => {
  const н = t => ф19.run('новыйИзСтроки(parseIncomingText(__arg, DB.materials)[0], DB.materials)', t);
  // с задания 26 — и поля карточки: серия, номер, процент разбором названия; цена грамма — только при известных граммах
  const поля = { серия: '', номер: '', процент: null, цена_г: null };
  assert.deepEqual(н('Kapous Magic Keratin 7.1 1 уп 300'),
    { ...поля, название: 'Kapous Magic Keratin 7.1', бренд: 'Kapous', тип: 'краска', цена: 300, серия: 'Magic Keratin', номер: '7.1' });
  assert.deepEqual(н('Igora 6.0 2 уп 1480 ₽'), { ...поля, название: 'Igora 6.0', бренд: 'Schwarzkopf', тип: 'краска', цена: 740, номер: '6.0', серия: 'Igora' });
  assert.deepEqual(н('Оксид Капус 9% 1 шт'), { ...поля, название: 'Оксид Капус 9%', бренд: 'Kapous', тип: 'оксид', цена: null, процент: 9 });
});

test('процент без такого оксида на складе не уходит к краске по слову бренда («Igora 9%» при «Краска Igora 12.0»)', () => {
  const a = loadApp(emptyDB({ materials: [...MATERIALS, mat('ig12', 'Schwarzkopf', 'Краска Igora 12.0', 'краска', 56, 747)] }));
  const [l] = a.run('parseFormulaText("Igora 9% (60)", DB.materials)');
  assert.equal(l.материал_id, null, 'краска не подставляется');
  assert.equal(l.кандидаты, null);
  assert.equal(l.граммы, 60);
  // а оксид с таким процентом — находится, бренд уточняет
  const [o] = a.run('parseFormulaText("Londa 6% (45)", DB.materials)');
  assert.equal(o.материал_id, 'ox6l');
});

/* ===== Одна форма номера: чужие записи (Matrix, Wella, Estel, Lebel, OLLIN) — выдуманный склад ЧУЖИЕ ===== */
const { ЧУЖИЕ } = require('./helpers');
const чужой = loadApp(emptyDB({ materials: ЧУЖИЕ }));
const формулаЧ = t => чужой.run('parseFormulaText(__arg, DB.materials)', t)
  .map(l => ({ id: l.материал_id, г: l.граммы, канд: l.кандидаты }));
const приходЧ = t => чужой.run('parseIncomingText(__arg, DB.materials)', t)
  .map(r => ({ id: r.материал_id, уп: r.уп, канд: r.кандидаты }));

test('формула: слэш, дефис, ведущий ноль и буквы находят свой материал', () => {
  assert.deepEqual(формулаЧ('Koleston 7/1 (30гр) + эстель 7-1 (20гр) + Shinefinity 07/13 (15 г)'), [
    { id: 'wk71', г: 30, канд: null }, { id: 'ee71', г: 20, канд: null }, { id: 'ws713', г: 15, канд: null },
  ]);
  assert.equal(формулаЧ('7/13 (10гр)')[0].id, 'ws713');                 // Wella без ведущего нуля — тот же номер
  assert.deepEqual(формулаЧ('SoColor 7N 30г + 7NN (15гр) + 8a 10 г'), [
    { id: 'mx7n', г: 30, канд: null }, { id: 'mx7nn', г: 15, канд: null }, { id: 'mx8a', г: 10, канд: null },
  ]);
  assert.deepEqual(формулаЧ('Materia B-7 (25 г) + 0/66 (5 гр)'), [
    { id: 'lb7', г: 25, канд: null }, { id: 'ee066', г: 5, канд: null },
  ]);
  // один номер у Wella и Estel — двусмысленность, оба в кандидатах
  assert.deepEqual(формулаЧ('7/1 (30гр)'), [{ id: null, г: 30, канд: ['wk71', 'ee71'] }]);
});

test('«Краска OLLIN 0/0 — 60 г» не подставляет OLLIN Silk: OLLIN 0/0 среди кандидатов', () => {
  // раньше код искался только с точкой: у «Краска OLLIN 0/0» кода не было, и по слову OLLIN вставала Silk 0.0
  for (const t of ['Краска OLLIN 0/0 — 60 г', 'Краска OLLIN 0/0 ( 60 г)']) {
    const [l] = формулаЧ(t);
    assert.notEqual(l.id, 'olsilk', t);
    assert.equal(l.г, 60, t);
    assert.ok(l.id === 'ol00' || (l.канд || []).includes('ol00'), t);
  }
  // «0/0», «0.0», «0.00» и «00» — один номер: в кандидатах и OLLIN 0/0, и BB 0.0
  for (const t of ['0/0 (30гр)', '0.0 (21гр)', '0.00 (5 гр)']) {
    const [l] = формулаЧ(t);
    assert.equal(l.id, null, t);
    assert.ok(l.канд.includes('ol00') && l.канд.includes('bb00'), t);
  }
  assert.equal(формулаЧ('BB 00 (10гр)')[0].id, 'bb00');
});

test('Lumia 4.0 и 4.00 — разные тубы, номер сравнивается точно', () => {
  assert.equal(формулаЧ('4.00 (10 гр)')[0].id, 'l400');
  assert.equal(формулаЧ('4.0 (10 гр)')[0].id, 'l40');
  assert.equal(формулаЧ('4/0 (10 гр)')[0].id, 'l40');
});

test('оксид по vol и голым числом при слове «оксид»', () => {
  assert.equal(формулаЧ('20 vol (60 гр)')[0].id, 'ox6lv');
  assert.equal(формулаЧ('Оксид 3 (45 гр)')[0].id, 'ox3h');
  assert.equal(formula('оксид 1,5 (60 гр)')[0].id, 'ox15');
});

test('«Пришло»: номер чужой записью находит материал', () => {
  assert.deepEqual(приходЧ('Estel Princess Essex 7/1 — 2 шт 800\nMatrix SoColor 7NN 1 шт 700\nOLLIN 0/0 3 шт 900'), [
    { id: 'ee71', уп: 2, канд: null }, { id: 'mx7nn', уп: 1, канд: null }, { id: null, уп: 3, канд: ['ol00', 'olsilk'] },
  ]);
});

test('склад с номерами через точку разбирается как раньше', () => {
  assert.deepEqual(formula('9.23 (5гр) + 6.21 (20 гр) + 1,5% (60гр)').map(l => l.id), ['l923', 'l621', 'ox15']);
  assert.deepEqual(formula('6.2 (20гр)')[0].канд, ['l62', 'bb62']);
  assert.equal(formula('Estel 0.66 (3 гр)')[0].id, 'e066');
});

test('буквенный код на g (Goldwell 7G): граммы ищутся без него', () => {
  // раньше регулярка граммов забирала сам номер: «7G (30 гр)» давало 7 г, краска не находилась
  assert.deepEqual(формулаЧ('7G (30 гр)'), [{ id: 'gt7g', г: 30, канд: null }]);
  assert.deepEqual(формулаЧ('7G 30г'), [{ id: 'gt7g', г: 30, канд: null }]);
  assert.deepEqual(формулаЧ('Topchic 7g 30'), [{ id: 'gt7g', г: 30, канд: null }]);
  assert.deepEqual(формулаЧ('6GB 20g'), [{ id: 'gt6gb', г: 20, канд: null }]);
  assert.deepEqual(формулаЧ('Topchic 7G'), [{ id: 'gt7g', г: 0, канд: null }]);   // номер есть у краски склада
  assert.deepEqual(формулаЧ('7N (30гр)'), [{ id: 'mx7n', г: 30, канд: null }]);
  assert.deepEqual(формулаЧ('30g'), [{ id: null, г: 30, канд: null }]);
  assert.deepEqual(formula('6.2 5g')[0], { id: null, г: 5, канд: ['l62', 'bb62'] }); // другой номер в строке — 5 г
  assert.deepEqual(приходЧ('Goldwell Topchic 7G 2 шт 1800'), [{ id: 'gt7g', уп: 2, канд: null }]);
});

/* ===== Задание 27: разбор — поиск по полям; двойной номер — вопрос, а не подстановка; словарь мастера =====
   Выдуманный склад после миграции (поля серия, номер, процент): номер 6.2 у Lumia и Be Color, 3% у Helen Seward
   и Londa, 0.55 у Lumia и Constant Delight. */
const сПолями = (m, поля) => ({ ...m, серия: '', номер: '', процент: null, ...поля });
const СКЛАД_27 = [
  сПолями(mat('l62', 'Helen Seward', 'Lumia 6.2', 'краска', 93, 892), { серия: 'Lumia', номер: '6.2' }),
  сПолями(mat('bc62', 'Be Hair', 'Be Color 6.2', 'краска', 93, 700), { серия: 'Be Color', номер: '6.2' }),
  сПолями(mat('l055', 'Helen Seward', 'Lumia 0.55', 'краска', 93, 892), { серия: 'Lumia', номер: '0.55' }),
  сПолями(mat('cd055', 'Constant Delight', 'CD 0.55', 'краска', 93, 600), { серия: 'CD', номер: '0.55' }),
  сПолями(mat('bb92', 'Helen Seward', 'BB 9.2', 'краска', 93, 950), { серия: 'BB', номер: '9.2' }),
  сПолями(mat('ol00', 'OLLIN', 'OLLIN 0.0', 'краска', 60, 300), { номер: '0.0' }),
  сПолями(mat('bb00', 'Helen Seward', 'BB 0.0', 'краска', 93, 950), { серия: 'BB', номер: '0.0' }),
  сПолями(mat('bbc18', 'Estel', 'Blond Bar BBC18', 'краска', 60, 500), { серия: 'Blond Bar', номер: 'BBC18' }),
  сПолями(mat('pig', 'OLLIN', 'Прямой пигмент синий (Ollin)', 'краска', 100, 400), {}),
  сПолями(mat('pigc', 'Concept', 'Прямой пигмент синий (Concept)', 'краска', 100, 400), {}),
  сПолями(mat('ox3h', 'Helen Seward', 'Оксид 3% · Helen Seward', 'оксид', 1050, 900), { процент: 3 }),
  сПолями(mat('ox3l', 'Londa', 'Оксид 3% · Londa', 'оксид', 1086, 774), { процент: 3 }),
  сПолями(mat('ox6h', 'Helen Seward', 'Оксид 6% · Helen Seward', 'оксид', 1050, 900), { процент: 6 }),
  сПолями(mat('ox6l', 'Londa', 'Оксид 6% · Londa', 'оксид', 1086, 774), { процент: 6 }),
  сПолями(mat('shp', 'Kezy', 'Шампунь Post color', 'уход', 1000, 1200), {}),
];
const ф27 = loadApp(emptyDB({ materials: СКЛАД_27 }));
const р27 = (t, словарь) => ф27.run('parseFormulaText(__arg.t, DB.materials, __arg.с)', { t, с: словарь || [] })
  .map(l => ({ id: l.материал_id, канд: l.кандидаты, бренд: l.бренд, нет: l.нет_на_складе, г: l.граммы }));
const id27 = (t, с) => р27(t, с)[0].id;

test('двойной номер: без серии — два кандидата, серия или бренд в строке — один', () => {
  assert.deepEqual(р27('6.2 (30гр)')[0], { id: null, канд: ['l62', 'bc62'], бренд: null, нет: null, г: 30 });
  assert.equal(id27('lumia 6.2 (30гр)'), 'l62');
  assert.equal(id27('люмиа 6.2 (30гр)'), 'l62');               // написание серии кириллицей из справочника
  assert.equal(id27('би хеир 6.2 (30гр)'), 'bc62');            // бренд кириллицей: Be Hair, серия Be Color
  assert.deepEqual(р27('3% (45гр)')[0].канд, ['ox3h', 'ox3l']);
  assert.equal(id27('лонда 3% (45гр)'), 'ox3l');
  assert.deepEqual(р27('0.55 (2гр)')[0].канд, ['l055', 'cd055']);
  assert.equal(id27('cd 0.55 (2гр)'), 'cd055');                 // «cd» — написание бренда Constant Delight
});

test('единственный материал с номером — он сам; номера нет на складе — «нет на складе» с разобранным', () => {
  const один = loadApp(emptyDB({ materials: СКЛАД_27.filter(m => m.id !== 'bc62') }));
  assert.equal(один.run('parseFormulaText("6.2 (30гр)", DB.materials)[0].материал_id'), 'l62');
  assert.deepEqual(р27('9.9 (10 гр)')[0], { id: null, канд: null, бренд: null, г: 10,
    нет: { тип: 'краска', бренд: '', серия: '', номер: '9.9', процент: null } });
  // серия своего бренда названа, а такого номера в ней нет: Lumia 9.2 — не BB 9.2
  assert.deepEqual(р27('lumia 9.2 (5гр)')[0].нет, { тип: 'краска', бренд: 'Helen Seward', серия: 'Lumia', номер: '9.2', процент: null });
  assert.deepEqual(р27('лонда 9% (60гр)')[0].нет, { тип: 'оксид', бренд: 'Londa', серия: '', номер: '', процент: 9 });
  // без номера и процента «нет на складе» не бывает: нечего заводить
  assert.equal(р27('ш (30гр)')[0].нет, null);
});

test('опечатка в бренде: «olin», «ollen» — OLLIN; слова от четырёх букв', () => {
  assert.equal(id27('olin 0/0 (40гр)'), 'ol00');
  assert.equal(id27('0/0 ollen (40гр)'), 'ol00');
  assert.deepEqual(р27('0/0 (40гр)')[0].канд, ['ol00', 'bb00']);
});

test('короткие и общие слова: «hs» — бренд в строке, «color» не сужает', () => {
  assert.equal(id27('hs 6% (45гр)'), 'ox6h');
  assert.deepEqual(р27('color 6.2 (30гр)')[0].канд, ['l62', 'bc62']);
  assert.equal(id27('BB 0.0 (10гр)'), 'bb00');                  // своя серия склада — как написана на складе
});

test('словарь мастера: её сокращение находит материал, явный номер другой краски главнее', () => {
  const ш = [{ id: 'd1', слово: 'ш', материал_id: 'shp' }];
  assert.deepEqual(р27('Ш (30гр)')[0], { id: null, канд: null, бренд: null, нет: null, г: 30 });
  assert.equal(id27('Ш (30гр)', ш), 'shp');
  const bbs = [{ id: 'd2', слово: 'bbs18', материал_id: 'bbc18' }];
  // без словаря: кода BBS18 на складе нет, но BBC18 в одной правке — вопрос с кандидатом, а не «завести» дубль (А7, 15.12)
  assert.deepEqual(р27('bbs18 (2гр)')[0].канд, ['bbc18']);
  assert.equal(р27('bbs18 (2гр)')[0].нет, null);
  assert.equal(id27('bbs18 (2гр)', bbs), 'bbc18');
  assert.equal(id27('BBS18 (1,5гр)', bbs), 'bbc18');
  assert.equal(id27('прямой синий (5гр)', [{ id: 'd3', слово: 'синий', материал_id: 'pig' }]), 'pig');
  assert.deepEqual(р27('прямой синий (5гр)')[0].канд, ['pig', 'pigc']);
  // «bb» в словаре — это BB 0.0; строка «bb 9.2» про другую краску: номер главнее слова
  const bb = [{ id: 'd4', слово: 'bb', материал_id: 'bb00' }];
  assert.equal(id27('bb 9.2 (5гр)', bb), 'bb92');
  assert.equal(id27('bb (5гр)', bb), 'bb00');
  // материал словаря удалили со склада — запись молчит
  assert.equal(id27('Ш (30гр)', [{ id: 'd5', слово: 'ш', материал_id: 'нет' }]), null);
});

test('общее написание серии из справочника («колор» у OLLIN и Inebrya) сужает только при названном бренде', () => {
  const a = loadApp(emptyDB({ materials: [СКЛАД_27[0], сПолями(mat('ic62', 'Inebrya', 'Inebrya Color 6.2', 'краска', 93, 700), { серия: 'Inebrya Color', номер: '6.2' })] }));
  const к = t => a.run('parseFormulaText(__arg, DB.materials)[0]', t);
  assert.deepEqual(к('колор 6.2 (30гр)').кандидаты, ['l62', 'ic62']);
  assert.deepEqual(к('color 6.2 (30гр)').кандидаты, ['l62', 'ic62']);
  assert.equal(к('инебрия колор 6.2 (30гр)').материал_id, 'ic62');
});

test('полное название одного из кандидатов в строке — это он, без вопроса (задание 27, приёмка)', () => {
  const ms = [
    { ...mat('o0', 'OLLIN', 'OLLIN 0.0', 'краска', 60, 500), серия: '', номер: '0.0', процент: null, цена_г: 8 },
    { ...mat('s0', 'OLLIN', 'Silk 0.0 · OLLIN', 'краска', 60, 500), серия: 'Silk', номер: '0.0', процент: null, цена_г: 8 },
    { ...mat('b0', 'Helen Seward', 'BB 0.0 · Helen Seward', 'краска', 100, 900), серия: 'BB', номер: '0.0', процент: null, цена_г: 9 },
  ];
  const a = loadApp(emptyDB({ materials: ms }));
  const f = t => a.run('parseFormulaText(__arg, DB.materials, [])', t)[0];
  assert.equal(f('Краска OLLIN 0/0 — 60 г').материал_id, 'o0');       // так она пишет в трёх работах
  assert.equal(f('Silk 0.0 (10 гр)').материал_id, 's0');
  assert.deepEqual(f('0/0 (60гр)').кандидаты, ['o0', 's0', 'b0']);        // одного номера мало — вопрос
  assert.equal(f('ollin 0/0 (60гр)').материал_id, 'o0');                  // «OLLIN 0.0» и есть полное название
  assert.deepEqual(f('0/0 ollin (60гр)').кандидаты, ['o0', 's0']);       // не по порядку — вопрос: Silk тоже OLLIN
});
