# Шрифты

Лежат в приложении, чтобы оно работало без интернета (файлы в `ASSETS` у `sw.js`).

| Файл | Шрифт | Начертания | Источник |
|---|---|---|---|
| `jost-cyrillic.woff2`, `jost-latin.woff2` | Jost (цифры, заголовки) | 200–500, вариативный | Google Fonts |
| `manrope-cyrillic.woff2`, `manrope-latin.woff2` | Manrope (текст) | 400–700, вариативный | Google Fonts |
| `onest-cyrillic.woff2`, `onest-latin.woff2` | Onest (текст оформления «Отлив») | 200–800, вариативный | Google Fonts |
| `prata-cyrillic.woff2`, `prata-latin.woff2` | Prata (крупные цифры «Отлива») | 400 | Google Fonts |

Все шрифты — под лицензией SIL Open Font License 1.1 (https://openfontlicense.org): можно встраивать
и распространять вместе с приложением. Подмножества — кириллица и латиница, как их отдаёт Google Fonts;
`unicode-range` в `css/app.css` и `css/otliv.css` совпадает с этими подмножествами.
