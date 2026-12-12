# Цех «Оболочка» — [js/app.js](../../js/app.js), [index.html](../../index.html), [sw.js](../../sw.js), [manifest.json](../../manifest.json)

## Навигация
- `TABS` — `{ключ: {t: заголовок, s: подзаголовок, r: render-функция}}`.
  Вкладки: `stock`, `services`, `works`, `expenses`, `report` + `settings` (шестерёнка).
- `go(tab)` — подсветка таббара, шапка, `#view`, FAB, прокрутка наверх. При включённом «Отливе»
  (`отлив()`) сразу отдаёт управление `Отлив.go(tab)` — экраны рисует otliv.js ([otliv.md](otliv.md)).
- `fabFor(tab)` — нижняя кнопка действия для вкладки.

**Новая вкладка** = render-функция в своём файле цеха + строка в `TABS` + кнопка в `nav.tabbar`
в index.html (+ `fabFor`, если нужна кнопка) + файл в `ASSETS` в sw.js. Для «Отлива» — ещё экран
в `ЭКРАНЫ` и кнопка в `#dock`.

Ещё в app.js: `ИК` — значки строк Настроек, `размерыЭкрана()` — тост с размерами экрана по нажатию
на номер сборки.

## Запуск (конец app.js)
1. Обработчики таббара. 2. `load()`. 3. `Отлив.старт()` — выбрать оформление до первой отрисовки.
4. `go('stock')`. 5. `pullSync()`. 6. Регистрация `sw.js` (только https). 7. `navigator.storage.persist()`.
8. Через 950 мс скрыть заставку.

## index.html
Только каркас: стили `#cssPink` (app.css) и `#cssOtliv` (otliv.css, с `disabled`), заставка `#splash`,
шапка (`#hTitle`, `#hSub`, `#gearBtn`), `main#view`, `#fabWrap`, таббар, шторка
(`#sheetBg/#sheet/#sheetTitle/#sheetBody/#sheetFoot`), `#toast`, confirm (`#confirmBg/#confirmMsg/#confirmYes`),
затем скрипты цехов по порядку. Элементы «Отлива» помечены `.o-only` (в розовом скрыты): круги
на воде `#foam`, дата `#oDate`, шкала уровней `#rail`, меню `#dock` с кружком `#puck`.

## Service worker
- `CACHE = 'colorist-vN'`, `ASSETS` — список офлайн-файлов: каркас, оба css, скрипты цехов
  (список `JS`), шрифты «Отлива», манифест и иконки. Добавили файл → внести и поднять N.
- install: кэш ASSETS + `skipWaiting`; activate: удалить старые кэши + `clients.claim`.
- fetch (только GET): сеть → положить копию в кэш; нет сети → кэш (без учёта query) → index.html.

## Оформление
Два оформления: розовое (ниже) и «Отлив» — [otliv.md](otliv.md).
- Палитра «Нюд-мокко» — CSS-переменные в `:root` ([css/app.css](../../css/app.css)).
- Мобильная колонка 390px, на ≥800px — 720px, сетки в 2–3 колонки, шторка становится модалкой.
- Шрифты: системный UI + Cormorant Garamond для заголовков (если установлен, иначе Georgia).
