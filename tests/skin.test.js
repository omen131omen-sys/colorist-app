/* Цех «Оформление»: у кого остаётся розовое, кому включается «Отлив». */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, emptyDB, mat } = require('./helpers');

test('на устройстве уже есть данные — оставляем розовое (так было до обновления)', () => {
  const app = loadApp();
  assert.equal(app.run('оформлениеПоУмолчанию(__arg)', emptyDB({ materials: [mat('m1', 'Lumia', 'Краска Lumia 9.24', 'краска', 60, 30)] })), 'pink');
  assert.equal(app.run('оформлениеПоУмолчанию(__arg)', emptyDB({ works: [{ id: 'w1', дата: '2026-11-01', цена: 500 }] })), 'pink');
  assert.equal(app.run('оформлениеПоУмолчанию(__arg)', emptyDB({ services: [{ id: 's1', название: 'Тонирование' }] })), 'pink');
});

test('новое пустое устройство — «Отлив» светлое', () => {
  const app = loadApp();
  assert.equal(app.run('оформлениеПоУмолчанию(__arg)', emptyDB({})), 'light');
  assert.equal(app.run('оформлениеПоУмолчанию(seed())'), 'light');
});

test('сохранённый выбор читается; незнакомое значение — розовое', () => {
  const app = loadApp();
  assert.equal(app.run('оформление()'), 'pink');
  app.run("localStorage.setItem(SKIN_KEY,'dark')");
  assert.equal(app.run('оформление()'), 'dark');
  app.run("localStorage.setItem(SKIN_KEY,'синее')");
  assert.equal(app.run('оформление()'), 'pink');
});
