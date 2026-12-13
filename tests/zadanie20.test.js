/* Задание 20: мелочи по отчёту тестирования сборки 34. DOM нет — окна заглушены. Данные выдуманные. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, emptyDB, mat } = require('./helpers');

/* приложение с заглушками окон: что открывалось — в журнале */
function app(db) {
  const a = loadApp(db);
  a.run(`__окна=[]; drawNewWork=function(){ __окна.push('работа'); }; editService=function(id){ __окна.push('услуга'); };
    openSheet=function(){}; closeSheet=function(){}; go=function(){}; toast=function(t){ __окна.push('тост: '+t); }; 0`);
  return a;
}
const УСЛУГИ = [{ id: 's1', название: 'Тонирование', цена_от: 3000, время_мин: 90 }, { id: 's2', название: 'Уход', цена_от: 2000, время_мин: 60 }];

test('черновик работы живёт между открытиями; «Отмена» и «Провести» его очищают; смена услуги — нет', () => {
  const a = app(emptyDB({ services: УСЛУГИ }));
  a.run('newWork(); _nw.формула="Lumia 6.2 (30)"; _nw.lines=[{материал_id:null, граммы:30}]');
  a.run('newWork()');                                        // закрыли шторку и открыли снова
  assert.equal(a.run('_nw.формула'), 'Lumia 6.2 (30)');
  a.run('_nw.услуга_id="s2"; loadNwLines(); newWork()');    // смена услуги
  assert.deepEqual(a.run('[_nw.формула, _nw.услуга_id, _nw.lines.length]'), ['Lumia 6.2 (30)', 's2', 1]);
  a.run('отменаРаботы(); newWork()');
  assert.deepEqual(a.run('[_nw.формула, _nw.lines.length]'), ['', 0]);
  // правка проведённой работы — свой черновик, новый не трогает
  a.run('_nw.формула="9.1 (20)"; DB.works.push({id:"w1", дата:"2026-12-01", услуга_id:"s1", услуга_назв:"Тонирование", шаги:[], нормы:[], цена:3000}); editWork("w1"); newWork()');
  assert.equal(a.run('_nw.формула'), '9.1 (20)');
});

test('«＋ Работа» без услуг открывает новую услугу, после сохранения — мастер работы', () => {
  const a = app(emptyDB());
  a.run('newWork()');
  assert.deepEqual(a.run('__окна'), ['услуга']);
  // сохранили услугу: поля формы — заглушкой getElementById
  a.run(`(() => { const поля={se_name:'Тонирование', se_price:'3000', se_price2:'', se_time:'90', se_time2:'', se_note:''};
    document.getElementById=id=>id in поля ? {value:поля[id], closest:()=>null} : null;
    _seНормы=[]; saveService('', 's9'); })()`);
  assert.equal(a.run('__окна[__окна.length-1]'), 'работа');
  assert.equal(a.run('_nw.услуга_id'), 's9');
});

test('«Материалы за период»: сумма справа — из неокруглённых значений, округление один раз', () => {
  const a = loadApp(emptyDB({ materials: [mat('a', 'X', 'A 1.1', 'краска', 100, 100), mat('b', 'X', 'B 1.2', 'краска', 100, 100)] }));
  const шаг = (id, г) => ({ название: '', материал_id: id, факт_граммы: г, списано: г, цена_г: 1.4 });
  const works = [{ id: 'w', дата: '2026-12-01', шаги: [шаг('a', 1), шаг('b', 1)] }];
  // строки по 1,4 ₽ показываются как 1 ₽, но вместе — 2,8 ₽ → 3 ₽, а не 1 + 1
  assert.equal(a.run('суммаМатериалов(__arg)', works), 3);
});

test('ключ сервера — только латиница и цифры', () => {
  const a = loadApp(emptyDB());
  assert.equal(a.run('ошибкаКлюча("abc123XYZ")'), '');
  assert.equal(a.run('ошибкаКлюча("ключ")'), 'латиница и цифры');
  assert.equal(a.run('ошибкаКлюча("ab-c")'), 'латиница и цифры');
  assert.equal(a.run('ошибкаКлюча("")'), '');
});

test('склонения в окне восстановления из копии', () => {
  const a = loadApp(emptyDB());
  const т = (m, w, д) => a.run('текстВосстановления(__arg)', { materials: Array(m).fill({}), works: Array(w).fill({}), _экспорт: д });
  assert.equal(т(73, 79, '2026-12-13'), 'Восстановить данные из копии от 2026-12-13? (73 материала, 79 работ). Текущие данные будут заменены.');
  assert.equal(т(63, 1), 'Восстановить данные из копии? (63 материала, 1 работа). Текущие данные будут заменены.');
  assert.equal(т(64, 2), 'Восстановить данные из копии? (64 материала, 2 работы). Текущие данные будут заменены.');
  assert.equal(т(11, 0), 'Восстановить данные из копии? (11 материалов, 0 работ). Текущие данные будут заменены.');
});

test('«Удалить все данные» с сервером говорит и про другие устройства', () => {
  const a = app(emptyDB());
  a.run('confirmDo=function(t){ __окна.push(t); }; localStorage.setItem(SYNC_KEY, JSON.stringify({url:"https://s.test", key:"k"})); resetData()');
  assert.match(a.run('__окна[0]'), /другие подключённые устройства/);
  const б = app(emptyDB());
  б.run('confirmDo=function(t){ __окна.push(t); }; resetData()');
  assert.doesNotMatch(б.run('__окна[0]'), /сервер|устройств/);
});
