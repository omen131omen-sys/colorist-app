# Шрифты

Лежат в приложении, чтобы оно работало без интернета (файлы в `ASSETS` у `sw.js`).

| Файл | Шрифт | Начертания | Источник |
|---|---|---|---|
| `jost-cyrillic.woff2`, `jost-latin.woff2` | Jost (цифры, заголовки) | 200–500, вариативный | Google Fonts |
| `manrope-cyrillic.woff2`, `manrope-latin.woff2` | Manrope (текст) | 400–700, вариативный | Google Fonts |
| `onest-cyrillic.woff2`, `onest-latin.woff2` | Onest (текст оформления «Отлив») | 200–800, вариативный | Google Fonts |
| `prata-cyrillic.woff2`, `prata-latin.woff2` | Prata (крупные цифры «Отлива») | 400 | Google Fonts |

Все шрифты — под лицензией SIL Open Font License 1.1 (https://openfontlicense.org): можно встраивать
и распространять вместе с приложением. Подмножества — кириллица и латиница, как их отдаёт Google Fonts.

В приложении шрифты грузит только `css/otliv.css` — Onest и Prata, его `unicode-range` совпадает
с этими подмножествами; розовое (`css/app.css`) на системных шрифтах, `@font-face` в нём нет.
Jost и Manrope приложение не грузит: их используют только `demo/` (берёт их с Google Fonts,
см. `demo/build.js`) и макеты `proto/` (Manrope отсюда — `proto/sklad-*.html`).
