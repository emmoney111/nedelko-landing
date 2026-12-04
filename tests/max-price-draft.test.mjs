import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMaxPost, moscowDate, parseMaxDraft } from '../src/lib/max-price-draft.ts';

test('formats copper and aluminium changes, with increases, decreases and a price link', () => {
  const draft = parseMaxDraft({ today: '2026-12-04', items: [
    { label: 'Медь', old_price: 765, new_price: 785, unit: '₽/кг', percent: 2.61 },
    { label: 'Алюминий — Сортовой', old_price: 140, new_price: 129, unit: '₽/кг', percent: -7.86 },
  ] });
  const post = makeMaxPost(draft);
  assert.match(post, /Изменения цен за 4 декабря/);
  assert.match(post, /Медь: 765 → 785 ₽\/кг \(\+2,61%\)/);
  assert.match(post, /Сортовой: 140 → 129 ₽\/кг \(-7,86%\)/);
  assert.match(post, /https:\/\/nedelkolomkmv\.ru\/#prices$/);
});

test('rejects unknown positions and does not create a post for no changes', () => {
  assert.equal(makeMaxPost(parseMaxDraft({ today: '2026-12-04', items: [] })), '');
  assert.throws(() => parseMaxDraft({ today: '2026-12-04', items: [{ label: 'Цинк' }] }));
  assert.equal(moscowDate(new Date('2026-12-03T20:59:59Z')), '2026-12-03');
  assert.equal(moscowDate(new Date('2026-12-03T21:00:00Z')), '2026-12-04');
});
