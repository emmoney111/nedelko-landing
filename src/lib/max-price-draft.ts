type Change = { label: string; unit: string; old_price: number; new_price: number; percent: number | null };
type MaxDraft = { today: string; items: Change[] };

const currency = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 });
const percentFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, signDisplay: 'always' });
const allowed = new Set(['Медь', 'Чёрный лом (засор 6%)', 'Алюминий — Электротех', 'Алюминий — Сортовой', 'Латунь']);

export function parseMaxDraft(data: unknown): MaxDraft {
  const d = data as Partial<MaxDraft> | null;
  if (!d || typeof d.today !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.today) ||
    !Number.isFinite(Date.parse(d.today + 'T00:00:00Z')) || !Array.isArray(d.items) ||
    d.items.length > 5 || !d.items.every((i) => i &&
      allowed.has(i.label) && typeof i.unit === 'string' &&
      Number.isFinite(i.old_price) && Number.isFinite(i.new_price) && i.old_price !== i.new_price &&
      (i.percent === null || Number.isFinite(i.percent))) ||
    new Set(d.items.map((i) => i.label)).size !== d.items.length) {
    throw new Error('Invalid MAX draft');
  }
  return { today: d.today, items: d.items };
}

export function moscowDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const a = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${a.year}-${a.month}-${a.day}`;
}

export function makeMaxPost(draft: MaxDraft) {
  if (!draft.items.length) return '';
  const day = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long' })
    .format(new Date(draft.today + 'T00:00:00Z'));
  return [
    `📊 ИП «Неделько» • Изменения цен за ${day}`,
    '',
    ...draft.items.map((i) => {
      const percent = i.percent ? ` (${percentFormat.format(i.percent)}%)` : '';
      return `• ${i.label}: ${currency.format(i.old_price)} → ${currency.format(i.new_price)} ${i.unit}${percent}`;
    }),
    '',
    'Смотреть актуальный прайс: https://nedelkolomkmv.ru/#prices',
  ].join('\n');
}
