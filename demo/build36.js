/* Демо сборки 36 для показа ссылкой: node demo/build36.js → demo/index.html (в git, Pages отдаёт /demo/).
   Настоящая оболочка и настоящие цеха, как у живого приложения, плюс выдуманная мастерица за три месяца
   (demo/demo-data.js). Отличия от живого: хранилище с префиксом (demo-start.js: живая база colorist_v7 на том же
   адресе недосягаема), сервер и файлы выключены (demo-mode.js), service worker не ставится, манифеста нет —
   демо не устанавливается как «то самое» приложение. Старый demo/build.js собирал «стекло» с отдельной оболочкой
   (skin.js); здесь оболочка — js/app.js, поэтому demo-mode подключается ДО app.js: база заполняется раньше,
   чем app.js её читает и рисует. Каждая замена проверяется: после правок цехов сборка не соберёт молча не то. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
function заменить(текст, что, на, где) {
  if (!текст.includes(что)) throw new Error(`${где}: не найдено «${что}» — поправьте demo/build36.js`);
  return текст.split(что).join(на);
}
const html = read('index.html');
const ЦЕХА = [...html.matchAll(/<script src="js\/([\w-]+)\.js"><\/script>/g)].map(m => m[1]);
if (ЦЕХА[ЦЕХА.length - 1] !== 'app') throw new Error('index.html: app.js должен подключаться последним');

let head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));
head = заменить(head, '<link rel="manifest" href="manifest.json">\n', '', 'head: manifest');
head = head.replace(/<script>try\{var c=\{light[^\n]*<\/script>\n/, '');          // цвет строки состояния читает localStorage
if (/<script/.test(head)) throw new Error('head: остался скрипт');
head = заменить(head, '<title>Колорист · Учёт расходников</title>', '<title>Учёт колориста · демо</title>', 'head: title');
head = заменить(head, 'href="css/app.css"', 'href="../css/app.css"', 'head: app.css');
head = заменить(head, 'href="css/otliv.css"', 'href="../css/otliv.css"', 'head: otliv.css');
head = head.split('href="icon180.png').join('href="../icon180.png');
head = `${head}<meta name="robots" content="noindex">\n<link rel="icon" href="../icon180.png">\n`;

const bodyStart = html.indexOf('<body>') + 6;
const firstScript = html.indexOf('<script src="js/');
// хвост — незакрытый перед скриптами комментарий «Цеха подключаются…»; закрытые комментарии разметки не трогаем
const markup = html.slice(bodyStart, firstScript).replace(/<!--(?:(?!-->)[\s\S])*$/, '').trimEnd();
if (!markup.includes('id="sheetBg"') || !markup.includes('id="confirmBg"')) throw new Error('разметка обрезана: нет шторки');

const цех = имя => {
  let код = read(`js/${имя}.js`);
  if (код.includes('localStorage')) код = код.split('localStorage').join('ДЕМО_LS');
  if (имя === 'app') код = заменить(код, "if('serviceWorker' in navigator && location.protocol==='https:'){", "if(false){", 'app.js: service worker');
  return код;
};
const скрипт = (код, имя) => {
  if (/<\/script/i.test(код)) throw new Error(`${имя}: «</script» внутри кода сломает страницу`);
  return `<script>/* ${имя} */\n${код}\n</script>`;
};
const скрипты = [
  скрипт(read('demo/demo-start.js'), 'demo-start.js'),
  ...ЦЕХА.filter(и => и !== 'app').map(и => скрипт(цех(и), и + '.js')),
  скрипт(read('demo/demo-data.js'), 'demo-data.js'),
  скрипт(read('demo/demo-mode.js'), 'demo-mode.js'),
  скрипт(цех('app'), 'app.js'),
];
const страница = `<!DOCTYPE html>\n<html lang="ru">\n<head>${head}</head>\n<body>${markup}\n\n${скрипты.join('\n')}\n</body>\n</html>\n`;
fs.writeFileSync(path.join(__dirname, 'index.html'), страница);
console.log('demo/index.html:', Math.round(страница.length / 1024), 'КБ, цехов', ЦЕХА.length);
