/* Числа учёта: граммы, цены, объёмы, остатки — не меньше нуля; время и упаковки — больше нуля.
   Статус у поля, без тоста (задание 19, отчёт тестирования сборки 34). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, emptyDB } = require('./helpers');

const app = loadApp(emptyDB());

test('ошибкаЧисла: минус — «не может быть меньше нуля», ноль там, где нужно больше нуля', () => {
  const о = (v, больше0) => app.run('ошибкаЧисла(__arg.v, __arg.b)', { v, b: больше0 });
  assert.equal(о('-10'), 'не может быть меньше нуля');
  assert.equal(о('-0.5'), 'не может быть меньше нуля');
  assert.equal(о('0'), '');
  assert.equal(о(''), '');
  assert.equal(о('30'), '');
  assert.equal(о('0', true), 'должно быть больше нуля');
  assert.equal(о('-1', true), 'не может быть меньше нуля');
  assert.equal(о('2.5', true), '');
});

test('поправка граммов: минус дефисом и типографский (U+2212), запятая', () => {
  const п = v => app.run('числоПоправки(__arg)', v);
  assert.equal(п('-61'), -61);
  assert.equal(п('\u221261'), -61);
  assert.equal(п('\u2212 61'), -61);
  assert.equal(п('50'), 50);
  assert.equal(п('2,5'), 2.5);
  assert.equal(п(''), 0);
  assert.equal(п('abc'), null);
});

test('образец в поле поправки — обычным дефисом', () => {
  assert.equal(app.run('ОБРАЗЕЦ_ПОПРАВКИ'), '50 или -61');
});

test('приход списком: строка с минусом не проводится', () => {
  const a = loadApp(emptyDB({ materials: [{ id: 'm1', бренд: 'X', название: 'A 7.1', тип: 'краска', объём_мл: 60,
    нетто_г: 56, тара_г: 0, цена_упаковки: 400, остаток_г: 10, мин_остаток_г: 5 }] }));
  assert.equal(a.run('incReady({материал_id:"m1", граммы:-56, сумма:400, уп:1})'), false);
  assert.equal(a.run('incReady({материал_id:"m1", граммы:56, сумма:-400, уп:1})'), false);
  assert.equal(a.run('incReady({материал_id:"m1", граммы:56, сумма:400, уп:-1})'), false);
  assert.equal(a.run('incReady({материал_id:"m1", граммы:56, сумма:400, уп:1})'), true);
});
