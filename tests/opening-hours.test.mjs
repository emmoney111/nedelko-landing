import test from 'node:test';
import assert from 'node:assert/strict';
import { openingStatus, parseSchedule, readHoursInputs, writeHoursInputs } from '../src/lib/opening-hours.ts';

const week = 'Пн–Пт 08:00–17:00, Сб 08:00–14:00, Вс — выходной';
const defaultInputs = readHoursInputs(week);
const regular = parseSchedule(defaultInputs.pyatigorsk);
const status = (schedule, time) => openingStatus(schedule, new Date(time)).label;

test('legacy contacts give both locations the same starting hours', () => {
  assert.deepEqual(defaultInputs.pyatigorsk, defaultInputs.minvody);
  assert.equal(status(regular, '2026-12-04T04:59:59Z'), 'Закрыто · откроемся сегодня в 08:00');
  assert.equal(status(regular, '2026-12-04T05:00:00Z'), 'Открыто до 17:00');
  assert.equal(status(regular, '2026-12-04T13:59:59Z'), 'Открыто до 17:00');
  assert.equal(status(regular, '2026-12-04T14:00:00Z'), 'Закрыто · откроемся завтра в 08:00');
  assert.equal(status(regular, '2026-12-05T05:00:00Z'), 'Открыто до 14:00');
  assert.equal(status(regular, '2026-12-05T11:00:00Z'), 'Закрыто · откроемся в понедельник в 08:00');
  assert.equal(status(regular, '2026-12-05T21:00:00Z'), 'Закрыто · откроемся завтра в 08:00');
});

test('each location has its own weekly schedule and date exceptions', () => {
  const inputs = readHoursInputs(week);
  inputs.pyatigorsk.exceptions = '04.12.2026 выходной\n05.12.2026 10:00–12:00';
  inputs.minvody.week = 'Пн–Сб 09:00–18:00, Вс выходной';
  const restored = readHoursInputs(writeHoursInputs(inputs));
  assert.deepEqual(restored, inputs);
  assert.equal(status(parseSchedule(restored.pyatigorsk), '2026-12-04T06:00:00Z'), 'Закрыто · откроемся завтра в 10:00');
  assert.equal(status(parseSchedule(restored.pyatigorsk), '2026-12-05T07:00:00Z'), 'Открыто до 12:00');
  assert.equal(status(parseSchedule(restored.minvody), '2026-12-04T06:00:00Z'), 'Открыто до 18:00');
});

test('bad dates, times and missing days never create a false open status', () => {
  for (const bad of ['31.02.2027 выходной','04.12.2026 09:75–12:00','04.12.2026 11:00–08:00','04.12.2026 выходной\n04.12.2026 11:00–17:00']) {
    assert.equal(parseSchedule({ week, exceptions: bad }), null);
  }
  assert.equal(parseSchedule({ week: 'Пн–Сб 08:00–14:00', exceptions: '' }), null);
  assert.equal(status(parseSchedule(readHoursInputs('{invalid').minvody), '2026-12-04T06:00:00Z'), 'График уточняйте по телефону');
  assert.equal(status(parseSchedule({ week: 'Пн–Вс выходной', exceptions: '05.01.2027 10:00–12:00' }), '2026-12-04T06:00:00Z'), 'Закрыто · откроемся 05.01 в 10:00');
});
