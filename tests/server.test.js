/* Сервер синхронизации: база с кириллицей должна возвращаться байт в байт.
   Поднимаем настоящий server/sync/server.js отдельным процессом во временной папке.
   SERVER_JS=путь — прогнать тот же тест против другой версии сервера (старой или из ветки). */
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { MATERIALS, emptyDB } = require('./helpers');

const SERVER = process.env.SERVER_JS || path.join(__dirname, '..', 'server', 'sync', 'server.js');
const KEY = 'test-key-not-real';
let порт, папка, сервер;

// Свободный порт: PORT=0 сервер не понимает (`+PORT || 8787`), поэтому спрашиваем систему сами.
const свободныйПорт = () => new Promise((ok, fail) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
  s.on('error', fail);
});

before(async () => {
  порт = await свободныйПорт();
  папка = fs.mkdtempSync(path.join(os.tmpdir(), 'colorist-sync-'));
  сервер = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PORT: String(порт), KEY, DATA_DIR: папка },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let вывод = '';
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error('сервер не поднялся: ' + вывод)), 10e3);
    сервер.stdout.on('data', d => { вывод += d; if (вывод.includes('sync server on')) { clearTimeout(t); ok(); } });
    сервер.stderr.on('data', d => { вывод += d; });
    сервер.on('exit', c => { clearTimeout(t); fail(new Error('сервер вышел с кодом ' + c + ': ' + вывод)); });
  });
});

after(async () => {
  if (сервер && сервер.exitCode === null) {
    const вышел = new Promise(ok => сервер.once('exit', ok));
    сервер.kill();
    await вышел;   // на Windows папку не удалить, пока процесс держит файлы
  }
  if (папка) fs.rmSync(папка, { recursive: true, force: true });
});

function запрос(method, { key = KEY, куски, тело } = {}) {
  return new Promise((ok, fail) => {
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers['X-Key'] = key;
    if (тело) headers['Content-Length'] = тело.length;   // одним куском — как шлёт fetch с телефона
    const req = http.request({ host: '127.0.0.1', port: порт, path: '/data', method, headers }, res => {
      const parts = [];
      res.on('data', ch => parts.push(ch));
      res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    });
    req.on('error', fail);
    if (куски) {
      // Без Content-Length тело идёт кусками chunked-кодировки: сервер получает каждый write()
      // отдельным событием 'data' — граница куска режет буквы ровно там, где мы её поставили.
      (async () => {
        for (const ch of куски) { req.write(ch); await new Promise(r => setImmediate(r)); }
        req.end();
      })().catch(fail);
    } else req.end(тело);
  });
}

// Выдуманный склад из helpers, размноженный до ~150 КБ, плюс работы с русскими полями и текстом.
function большаяБаза() {
  const materials = [], works = [];
  for (let i = 0; materials.length < 400; i++) {
    for (const m of MATERIALS) materials.push({ ...m, id: m.id + '-' + i, заметка: 'Оттенок «' + m.название + '» — брать к осени' });
  }
  for (let i = 0; i < 150; i++) {
    works.push({ id: 'w' + i, дата: '2026-11-' + String(i % 28 + 1).padStart(2, '0'), клиент: 'Клиентка №' + i,
      услуга: 'Окрашивание корней', факт_оксида: 45 + i % 7, сумма: 3500 + i, комментарий: 'Выход в холодный бежевый, тон ровный' });
  }
  return { updatedAt: 1765500000000, db: emptyDB({ materials, works }) };
}

const тело = Buffer.from(JSON.stringify(большаяБаза()), 'utf8');
const ПОРЧА = '�';

function проверитьОтвет(r) {
  assert.strictEqual(r.status, 200);
  const текст = r.body.toString('utf8');
  const битых = текст.split(ПОРЧА).length - 1;
  assert.strictEqual(битых, 0, `в базе с сервера ${битых} знаков «${ПОРЧА}»`);
  assert.ok(r.body.equals(тело), 'база с сервера отличается от отправленной');
  assert.match(r.headers['content-type'], /charset=utf-8/i);
}

test('база ~150 КБ с кириллицей', () => {
  assert.ok(тело.length > 140e3 && тело.length < 200e3, 'размер базы ' + тело.length);
});

test('без ключа — 401', async () => {
  const r = await запрос('GET', { key: '' });
  assert.strictEqual(r.status, 401);
});

test('PUT кусками по 1000 байт → GET возвращает базу байт в байт', async () => {
  const куски = [];
  for (let i = 0; i < тело.length; i += 1000) куски.push(тело.subarray(i, i + 1000));
  const put = await запрос('PUT', { куски });
  assert.strictEqual(put.status, 200, put.body.toString());
  проверитьОтвет(await запрос('GET'));
});

test('PUT одним куском → GET возвращает базу байт в байт', async () => {
  // Сначала затираем базу другой, чтобы GET не отдал результат предыдущего теста.
  const пусто = await запрос('PUT', { тело: Buffer.from(JSON.stringify({ updatedAt: 1, db: emptyDB() })) });
  assert.strictEqual(пусто.status, 200);
  const put = await запрос('PUT', { тело });
  assert.strictEqual(put.status, 200, put.body.toString());
  проверитьОтвет(await запрос('GET'));
});
