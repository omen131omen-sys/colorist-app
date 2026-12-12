# Учёт колориста — документация

PWA для парикмахера-колориста: склад красок и оксидов в граммах, прайс услуг, журнал работ
с себестоимостью и маржой, траты, аналитика, синхронизация между устройствами.
Работает без сборки и без фреймворков: обычные HTML + CSS + JS, данные в `localStorage`
браузера, по желанию зеркалятся на свой сервер.

## Карта проекта

```
index.html          каркас: заставка, шапка, <main id="view">, таббар, шторка, тост, confirm;
                    подключает цеха по порядку (см. architecture.md)
css/app.css         стили розового оформления (палитра «Нюд-мокко» в :root)
css/otliv.css       стили второго оформления «Отлив» (светлое/тёмное); подключён с disabled, включает otliv.js
js/                 код по цехам, порядок подключения важен:
  core.js           ядро: форматирование, даты/периоды, иконки, шторка/тост/confirm
  costing.js        экономика: цена за грамм, маржа, нормы расхода, себестоимость
  store.js          хранилище: DB, localStorage['colorist_v7'], мигрируй(), APP_BUILD
  parser.js         распознавание формул DIKIDI, накладных и голосовой диктовки
  stock.js          экран «Склад» + приход + карточка материала
  order.js          заказ поставщику: позиции «мало» по поставщикам → в мессенджер
  services.js       экран «Услуги» (прайс + типовой расход)
  works.js          экран «Работы» + мастер расчёта работы
  expenses.js       экран «Расход» + оборудование
  report.js         экран «Отчёт»
  settings.js       экран «Настройки» + справочник норм + строка «Оформление» (сама шторка
                    выбора — оформлениеSheet() в otliv.js)
  sync.js           синхронизация с сервером + резервные копии
  otliv.js          оформление «Отлив»: свои экраны поверх общих данных и окон; выбор хранится
                    на устройстве (colorist_skin), не в базе
  app.js            навигация, FAB, запуск (подключается последним)
sw.js               service worker: офлайн-кэш; список ASSETS и номер CACHE
manifest.json       манифест PWA; icon180/512.png — иконки
voice-test.html     отдельная страница «формула голосом» (⚙️ → Тест голоса); данные только читает
fonts/              шрифты офлайн (README.md внутри): Onest и Prata — «Отлив»;
                    Jost и Manrope — только demo/ и proto/, приложение их не грузит
tests/              автотесты логики (node --test) + tests/ui/layout-check.js — проверка вёрстки
                    через Playwright (не node --test), см. development.md
demo/               демо для показа ссылкой: своя старая «стеклянная» оболочка (skin.*), выдуманные
                    данные, сборка node demo/build.js → demo/dist/ (вне git)
proto/              HTML-макеты дизайна Склада и «Отлива» (sklad-v3…v11b, otliv.html, compare.html),
                    reels-notes.md — заметки по дизайну. Не часть приложения
server/             серверная часть: server/sync/server.js (Node, одна база по ключу), unit-файл,
                    nginx-конфиг, install-nginx.sh; см. workshops/server.md
docs/               эта документация; docs/plans/ — ТЗ прошлых этапов

Вне git (.gitignore):
data/backups/       JSON-копии базы мастерицы (реальные данные); data/proto.json — база для макетов;
                    data/sheets/ — исходные Excel склада
private/            деловые заметки (business.md), скриншоты экранов, записи
archive/            монолит index.html и sw.js до разбиения (2026-10-30), эталон поведения
server/onecommand.txt  доступ к серверу
demo/dist/, proto/_glass/  сборка демо и копия «стеклянной» версии приложения
.playwright-mcp/    скрипты и логи консоли от проверок в браузере
```

## Документы

| Документ | О чём |
|---|---|
| [roadmap.md](roadmap.md) | **Карта функций:** что есть, что в планах, что проверить, что отклонено; очередь и журнал решений |
| [development.md](development.md) | **Как вести разработку:** ветки, выпуск версии, тесты, откат |
| [architecture.md](architecture.md) | Как устроено приложение: рендер, состояние, поток данных, порядок скриптов |
| [data-model.md](data-model.md) | Полная схема базы `DB`: все сущности, поля, миграции |
| [issues.md](issues.md) | Найденные баги, риски и идеи улучшений (бэклог) |
| **Цеха** | |
| [workshops/core.md](workshops/core.md) | Ядро: утилиты, периоды, UI-примитивы |
| [workshops/costing.md](workshops/costing.md) | Экономика: как считается себестоимость и маржа |
| [workshops/store.md](workshops/store.md) | Хранилище и миграции |
| [workshops/parser.md](workshops/parser.md) | Распознавание формул и списков покупок |
| [workshops/stock.md](workshops/stock.md) | Склад |
| [workshops/order.md](workshops/order.md) | Заказ поставщику и поставщики |
| [workshops/services.md](workshops/services.md) | Услуги |
| [workshops/works.md](workshops/works.md) | Работы |
| [workshops/expenses.md](workshops/expenses.md) | Расход и оборудование |
| [workshops/report.md](workshops/report.md) | Отчёт |
| [workshops/settings.md](workshops/settings.md) | Настройки и нормы |
| [workshops/sync.md](workshops/sync.md) | Синхронизация и резервные копии |
| [workshops/otliv.md](workshops/otliv.md) | Оформление «Отлив»: выбор, свои экраны поверх общих данных |
| [workshops/app.md](workshops/app.md) | Оболочка: навигация, запуск, PWA |
| [workshops/server.md](workshops/server.md) | Серверная часть |

## Как запустить локально

Нужен любой статический сервер (с `file://` service worker не регистрируется, остальное работает):

```
python -m http.server 8793
```

Открыть `http://127.0.0.1:8793/`. Данные: ⚙️ → «Восстановить из копии» → файл из `data/backups/`.

Тесты: `node --test`.

## Выкладка

Сайт — GitHub Pages из ветки `main` репозитория `omen131omen-sys/colorist-app`: push в `main` =
обновление у мастерицы на телефоне. Порядок выпуска, ветка `dev` и откат — в [development.md](development.md).
Данные клиентов (`data/`) и доступ к серверу (`server/onecommand.txt`) в git не попадают (`.gitignore`).
