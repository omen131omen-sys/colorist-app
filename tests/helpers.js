/* Загрузчик цехов для тестов в Node — без браузера.
   Файлы js/ — классические скрипты с общим глобальным scope, поэтому грузим их по очереди
   в один vm-контекст, как это делает браузер. DOM не нужен: тестируем чистую логику. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ЦЕХА = ['core', 'brands', 'costing', 'store', 'parser', 'stock', 'order', 'services', 'works', 'expenses', 'report', 'settings', 'sync', 'otliv'];

/* globals — что подставить в контекст до загрузки цехов (поверх заглушек): fetch с заготовленными ответами,
   таймеры и т. п. (для обмена с сервером, см. sync-server.test.js). */
function loadApp(db, globals = {}) {
  const mem = {};
  const ctx = vm.createContext({
    console,
    localStorage: {
      getItem: k => (k in mem ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: k => { delete mem[k]; },
    },
    window: { addEventListener() {} },
    navigator: {},
    location: { protocol: 'http:' },
    document: { getElementById: () => null, querySelectorAll: () => [] },
    ...globals,                       // своё перекрывает заглушки: window и document для шторок и истории
  });
  for (const f of ЦЕХА) {
    const file = path.join(__dirname, '..', 'js', f + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  const app = {
    // выполнить выражение внутри приложения; результат — обычный JSON (объекты из vm-контекста
    // с чужими прототипами deepStrictEqual не сравнивает)
    run(expr, arg) {
      ctx.__arg = arg === undefined ? undefined : JSON.parse(JSON.stringify(arg));
      const v = vm.runInContext(expr, ctx);
      return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
    },
    // то же для выражения, которое возвращает обещание (syncNow)
    async runAsync(expr, arg) {
      ctx.__arg = arg === undefined ? undefined : JSON.parse(JSON.stringify(arg));
      const v = await vm.runInContext(expr, ctx);
      return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
    },
    setDB(d) { app.run('DB = __arg', d); },
  };
  if (db) app.setDB(db);
  return app;
}

/* Небольшой выдуманный склад — реальных данных в публичном репозитории нет. */
const mat = (id, бренд, название, тип, нетто_г, цена_упаковки, остаток_г = 100) =>
  ({ id, бренд, название, тип, объём_мл: 0, тара_г: 0, нетто_г, цена_упаковки, остаток_г, мин_остаток_г: 30 });

const MATERIALS = [
  mat('l1012', 'Helen Seward', 'Краска Lumia 10.12', 'краска', 93, 892),
  mat('l923', 'Helen Seward', 'Краска Lumia 9.23', 'краска', 93, 892),
  mat('l92', 'Helen Seward', 'Краска Lumia 9.2', 'краска', 93, 892),
  mat('l621', 'Helen Seward', 'Краска Lumia 6.21', 'краска', 93, 892),
  mat('l62', 'Helen Seward', 'Краска Lumia 6.2', 'краска', 93, 892),
  mat('bb62', 'Helen Seward', 'Краска BB 6.2', 'краска', 93, 950),
  mat('e066', 'Estel', 'Краска Estel Princess 0.66', 'краска', 56, 400),
  mat('ox15', 'Helen Seward', 'Оксид 1.5% · Helen Seward', 'оксид', 1050, 900),
  mat('ox6h', 'Helen Seward', 'Оксид 6% · Helen Seward', 'оксид', 1050, 900),
  mat('ox6l', 'Londa', 'Оксид 6% 20vol · Londa', 'оксид', 1086, 774),
  mat('pwd', 'Kezy', 'Пудра обесцвечивающая', 'пудра', 500, 1800),
  mat('shp', 'Kezy', 'Шампунь Post color', 'уход', 1000, 1200),
];

/* Склад с чужими записями номера (выдумано, цены условные): Matrix пишет буквы, Wella — слэш и ведущий ноль,
   Goldwell — 7G (латинская g, как у граммов), Estel — дефис и слэш, Lebel — буква с дефисом, у OLLIN номер 0/0 рядом с BB 0.0 и OLLIN Silk 0.0.
   Lumia 4.0 и 4.00 — две разные тубы (у Lumia есть интенсивный натуральный .00). */
const ЧУЖИЕ = [
  mat('mx7n', 'Matrix', 'Краска SoColor 7N', 'краска', 90, 700),
  mat('mx7nn', 'Matrix', 'Краска SoColor 7NN', 'краска', 90, 700),
  mat('mx8a', 'Matrix', 'Краска SoColor 8A', 'краска', 90, 700),
  mat('gt7g', 'Goldwell', 'Краска Topchic 7G', 'краска', 60, 900),      // буквенный код на g — не граммы
  mat('gt6gb', 'Goldwell', 'Краска Topchic 6GB', 'краска', 60, 900),
  mat('wk71', 'Wella', 'Краска Koleston 7/1', 'краска', 60, 900),
  mat('ws713', 'Wella', 'Краска Shinefinity 07/13', 'краска', 60, 1100),
  mat('ee71', 'Estel', 'Краска Princess Essex 7-1', 'краска', 60, 400),
  mat('ee066', 'Estel', 'Корректор Princess Essex 0/66', 'краска', 60, 400),
  mat('ebbc18', 'Estel', 'Краска Estel Blondbar BBC18', 'краска', 60, 500),
  mat('lb7', 'Lebel', 'Краска Materia B-7', 'краска', 80, 1500),
  mat('ol00', 'OLLIN', 'Краска OLLIN 0/0', 'краска', 60, 300),
  mat('olsilk', 'OLLIN', 'Краска OLLIN Silk 0.0', 'краска', 60, 350),
  mat('bb00', 'Helen Seward', 'Краска BB 0.0', 'краска', 93, 950),
  mat('l40', 'Helen Seward', 'Краска Lumia 4.0', 'краска', 93, 892),
  mat('l400', 'Helen Seward', 'Краска Lumia 4.00', 'краска', 93, 892),
  mat('ox6lv', 'Londa', 'Оксид 6% 20vol · Londa', 'оксид', 1086, 774),
  mat('ox3h', 'Helen Seward', 'Оксид 3% · Helen Seward', 'оксид', 1050, 900),
];

const emptyDB = (over = {}) => ({
  materials: [], services: [], works: [], purchases: [], expenses: [],
  equipment: [], _v: 4, ...over,
});

/* Копия-образец для Отчёта: выдуманный учёт с августа по ноябрь 2026. Август внесён задним числом
   без себестоимости (как у первой пользовательницы — из-за этого и появилась граница маржи):
   после мигрируй() у образца граница 1 сентября.
   Шаг с цена_г: null — сохранён до 12.12, считается по текущей цене склада (gpr). */
function образецОтчёта() {
  const шаг = (материал_id, г, цена_г) => ({ название: '', материал_id, факт_граммы: г, списано: г, цена_г });
  const работа = (id, дата, назв, цена, время, себестоимость, шаги = []) =>
    ({ id, дата, услуга_id: 'нет', услуга_назв: назв, цена, время, себестоимость, маржа: цена - себестоимость, шаги, нормы: [] });
  const трата = (id, дата, категория, сумма) => ({ id, дата, категория, сумма, заметка: '' });
  return emptyDB({
    materials: MATERIALS,
    works: [
      работа('a1', '2026-08-10', 'Тонирование', 8000, 120, 0),             // пн, до границы
      работа('a2', '2026-08-16', 'Однотонное', 5000, 90, 0),                // вс, до границы
      работа('s1', '2026-09-05', 'Уход', 2000, 60, 400),                    // сб
      работа('o1', '2026-10-12', 'Тонирование', 7000, 120, 1500),          // пн
      работа('n1', '2026-11-02', 'Тонирование', 6000, 120, 1000,           // пн
        [шаг('l92', 30, 10), шаг('ox15', 60, 0.5)]),
      работа('n2', '2026-11-08', 'Однотонное', 5000, 150, 900,             // вс
        [шаг('l62', 40, 9.6), шаг('ox6h', 80, null)]),
      работа('n3', '2026-11-15', 'Уход', 3000, 60, 300, [шаг('shp', 20, 1.2)]),   // вс
      работа('n4', '2026-11-21', 'Тонирование', 4000, 90, 500,             // сб
        [шаг('ox15', 100, 0.9), шаг('pwd', 25, 3.6)]),
    ],
    expenses: [
      трата('e1', '2026-08-01', 'аренда', 10000),
      трата('e2', '2026-09-01', 'аренда', 10000),
      трата('e3', '2026-10-03', 'материалы', 3000),
      трата('e4', '2026-11-01', 'аренда', 10000),
      трата('e5', '2026-11-20', 'такси', 2500),
    ],
  });
}

module.exports = { loadApp, MATERIALS, ЧУЖИЕ, emptyDB, mat, образецОтчёта };
