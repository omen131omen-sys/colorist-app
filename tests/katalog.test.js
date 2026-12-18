/* Каталог ухода (brands.js: уход — Olaplex, Malibu C, Joico, Dr. Sorbie): узнавание продукта, «Приход», бренд латиницей. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, emptyDB } = require('./helpers');

const app = loadApp(emptyDB());
const приход = (a, t) => a.run(`(()=>{ const s=разборСклада(__arg, DB.materials), ст=сверкаСкладаПодробно(s, DB.materials);
  return {г:s.группы.map(g=>[g.бренд, g.серия, g.тип, g.объём, g.цена]), ст:ст.map(x=>x.с), id:ст.map(x=>x.id),
    м:материалыИзСписка(s, DB.materials).материалы}; })()`, t);

test('каталог: имена у бренда не повторяются, каждый продукт узнаётся по своему названию — с брендом и без', () => {
  const плохо = app.run(`СПРАВОЧНИК_БРЕНДОВ.filter(b=>b.уход).flatMap(b=>b.уход.flatMap(п=>{
    const и=имяПродукта(п), out=[];
    if(b.уход.filter(x=>имяПродукта(x)===и).length>1) out.push('дважды '+b.бренд+' '+и);
    if(!ГРУППА_ВИДА[п.вид]) out.push('вид '+п.вид);
    [[и, b.бренд],[b.бренд+' '+и, ''],[и+' '+b.бренд, '']].forEach(([н, бр])=>{ const к=продуктПоНазванию(н, бр); if(!к || к.п!==п) out.push(н+' → '+(к?имяПродукта(к.п):'нет')); });
    return out; }))`);
  assert.deepEqual(плохо, []);
});

test('каталог: приход каждого продукта — его карточка; второй раз — приход к ней, а не дубль', () => {
  const a = loadApp(emptyDB());
  const строки = a.run(`СПРАВОЧНИК_БРЕНДОВ.filter(b=>b.уход).flatMap(b=>b.уход.map(п=>b.бренд+' '+имяПродукта(п)+' 200 г 1000 руб'))`);
  const р = приход(a, строки.join('\n'));
  assert.deepEqual(р.ст.filter(x => x !== 'готово'), []);
  assert.equal(р.м.length, строки.length);
  a.run('DB.materials=__arg; 0', р.м);
  const р2 = приход(a, строки.join('\n'));
  assert.deepEqual(р2.id, р.м.map(m => m.id));
});

test('приход ухода: как пишут на самом деле', () => {
  const н = t => приход(app, t).г[0];
  assert.deepEqual(н('Olaplex №1 525 мл 9000'), ['Olaplex', 'No.1 Bond Multiplier', 'уход', 525, 9000]);
  assert.deepEqual(н('Олаплекс 2 525мл 9 000'), ['Olaplex', 'No.2 Bond Perfector', 'уход', 525, 9000]);
  assert.deepEqual(н('олаплекс 4р 1000 5200'), ['Olaplex', 'Шампунь No.4P Blonde Enhancer', 'уход', 1000, 5200]);
  assert.deepEqual(н('Olaplex 4 в 1 маска 370 мл 7000'), ['Olaplex', 'Маска 4-in-1 Moisture', 'уход', 370, 7000]);
  assert.deepEqual(н('Доктор Сорби шампунь репеир 1000 мл 6650'), ['Dr. Sorbie', 'Шампунь Repair Anti-Chlorine', 'уход', 1000, 6650]);
  assert.deepEqual(н('Джойко дефай демедж кондиционер 1000 мл 3900'), ['Joico', 'Кондиционер Defy Damage', 'уход', 1000, 3900]);
  assert.deepEqual(н('Malibu C Новинка 50 мл 900'), ['Malibu C', 'Новинка', 'уход', 50, 900]);   // нет в каталоге — уход, не краска
  // объём не написан, фасовок несколько — не угадываем
  assert.deepEqual(приход(app, 'Olaplex 4 900').ст, ['объём']);
  assert.deepEqual(приход(app, 'Olaplex').ст, ['мусор']);
});

test('саше: «12 шт 4500» — 12 саше по 5 г за 4500; флаконы — по штукам', () => {
  const м = t => приход(app, t).м.map(m => [m.название, m.остаток_г, m.цена_г])[0];
  assert.deepEqual(м('Малибу колор препейр 12 саше 4 500'), ['Color Prepare · Malibu C', 60, 75]);
  assert.deepEqual(м('Malibu C Color Prepare 5 г 450'), ['Color Prepare · Malibu C', 5, 90]);
  assert.deepEqual(м('Malibu CPR 6 шт 3600'), ['CPR Color Pigment Remover · Malibu C', 120, 30]);
  assert.deepEqual(м('olaplex bond perfector 2 шт 525 мл 18000').slice(0, 2), ['No.2 Bond Perfector · Olaplex', 1050]);
});

test('краска Joico — как раньше; бренд отдельной строкой — шапка для ухода под ней', () => {
  assert.deepEqual(приход(app, 'Joico Vero K-Pak Color 74 мл 1200\n6N, 7NA').м.map(m => m.название), ['Vero K-PAK 6N · Joico', 'Vero K-PAK 7NA · Joico']);
  assert.deepEqual(приход(app, 'Olaplex\n№1 525 мл 9000\n№2 525 мл 9000\nKeune Tinta Color 60 мл 790\n7.1').м.map(m => m.название),
    ['No.1 Bond Multiplier · Olaplex', 'No.2 Bond Perfector · Olaplex', 'Tinta Color 7.1 · Keune']);
});

test('бренд кириллицей: известный — в латиницу, неизвестный «Приход» не записывает; серия — как в справочнике', () => {
  assert.deepEqual(приход(app, 'Шампунь Природный Мастер 500 мл 400').г[0][0], '—');
  const ст = app.run(`(()=>{ const s=разборСклада('Olaplex 1 525 мл 9000', []); s.группы[0].бренд='Мой Бренд'; return сверкаСкладаПодробно(s, []); })()`);
  assert.equal(ст[0].с, 'бренд');
  assert.equal(app.run('серияКакНаУпаковке("люмишайн", "Joico", [], "краска")'), 'LumiShine');
  assert.equal(app.run('серияКакНаУпаковке("веро", "джойко", [], "краска")'), 'Vero K-PAK');
  assert.equal(app.run('серияКакНаУпаковке("Глосс", "Helen Seward", [], "оксид")'), 'Глосс');   // своё слово мастера
});

test('подсказки продуктов: по бренду, по номеру, по-русски', () => {
  const в = (т, б = '', тип) => app.run('вариантыПодсказки("продукт", __arg.т, __arg.б, [], 5, __arg.тип).map(x=>x.знач+" · "+x.бренд)', { т, б, тип });
  assert.equal(в('4', 'Olaplex')[0], 'Шампунь No.4 Bond Maintenance · Olaplex');
  assert.equal(в('колор преп', 'Malibu C')[0], 'Color Prepare · Malibu C');
  assert.ok(в('маска', 'Dr. Sorbie').every(x => x.startsWith('Маска')));
  assert.ok(в('', 'Olaplex').length > 0);
  assert.deepEqual(в('', ''), []);
  assert.deepEqual(в('cpr', '', 'уход'), []);            // смывка — не в уходе
  assert.deepEqual(в('тинта', 'Keune'), []);
});

test('формула: уход по номеру и по-русски — тот самый продукт; нет на складе — «Завести» с готовым названием', () => {
  const a = loadApp(emptyDB());
  a.run(`DB.materials=материалыИзСписка(разборСклада('Olaplex 1 525 мл 9000\\nOlaplex 2 525 мл 9000\\nMalibu C Crystal Gel 12 шт 4500\\nJoico Lumishine 74 мл 1150\\n6N', []), []).материалы; 0`);
  const ф = t => a.run('parseFormulaText(__arg, DB.materials, []).map(l=>[(mById(l.материал_id)||{}).название||null, l.граммы])', t);
  assert.deepEqual(ф('6N 30 + олаплекс 1 4'), [['LumiShine 6N · Joico', 30], ['No.1 Bond Multiplier · Olaplex', 4]]);
  assert.deepEqual(ф('Olaplex №2 (15гр)'), [['No.2 Bond Perfector · Olaplex', 15]]);
  assert.deepEqual(ф('малибу кристал гель 5 г'), [['Crystal Gel · Malibu C', 5]]);
  assert.deepEqual(ф('олаплекс 1'), [['No.1 Bond Multiplier · Olaplex', 0]]);
  assert.equal(a.run('parseFormulaText("олаплекс 7 2 г", DB.materials, [])[0].нет_на_складе.название'), 'No.7 Bonding Oil');
});
