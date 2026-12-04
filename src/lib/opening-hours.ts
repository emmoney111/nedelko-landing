export const PICKUP_LOCATIONS = [
  { id: 'pyatigorsk', name: 'Пятигорск' },
  { id: 'minvody', name: 'Минеральные Воды' },
] as const;

export type PickupId = (typeof PICKUP_LOCATIONS)[number]['id'];
type HoursInput = { week: string; exceptions: string };
export type HoursInputs = Record<PickupId, HoursInput>;
type Interval = { opens: number; closes: number };
type Schedule = {
  week: Map<number, Interval | null>;
  exceptions: Map<string, Interval | null>;
};

const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const openingDay = [
  'в понедельник', 'во вторник', 'в среду', 'в четверг',
  'в пятницу', 'в субботу', 'в воскресенье',
];
const moscowClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Moscow',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const emptyInputs = (week: string): HoursInputs => ({
  pyatigorsk: { week, exceptions: '' },
  minvody: { week, exceptions: '' },
});

// Older contact rows contain one plain-text schedule. Keep accepting it until
// the owner saves separate schedules, using the existing contacts.hours field.
export function readHoursInputs(value: string): HoursInputs {
  if (!value.trimStart().startsWith('{')) return emptyInputs(value);
  try {
    const { version, pyatigorsk, minvody } = JSON.parse(value);
    if (version === 1 && [pyatigorsk, minvody].every(
      (location) => typeof location?.week === 'string' &&
        typeof location?.exceptions === 'string')) {
      return { pyatigorsk, minvody };
    }
  } catch {
    // Don't display an open status if saved hours cannot be decoded.
  }
  return emptyInputs('');
}

function interval(value: string): Interval | null | undefined {
  const clean = value.trim().replace(/^[-–—]\s*/, '');
  if (/^(выходной|закрыто)$/iu.test(clean)) return null;
  const times = clean.match(/^(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})$/u);
  if (!times) return undefined;
  const [oh, om, ch, cm] = times.slice(1).map(Number);
  const opens = oh * 60 + om;
  const closes = ch * 60 + cm;
  if (oh > 23 || ch > 24 || om > 59 || cm > 59 || (ch === 24 && cm) || closes <= opens) return undefined;
  return { opens, closes };
}

export function parseSchedule({ week, exceptions }: HoursInput): Schedule | null {
  const days = new Map<number, Interval | null>();
  const dates = new Map<string, Interval | null>();
  for (const row of week.trim().toLowerCase().split(/[,;\n]+/u)) {
    const parts = row.trim().match(/^([а-я]{2})(?:\s*[-–—]\s*([а-я]{2}))?\s+(.+)$/u);
    if (!parts) return null;
    const start = weekdays.indexOf(parts[1]);
    const end = parts[2] ? weekdays.indexOf(parts[2]) : start;
    const hours = interval(parts[3]);
    if (start < 0 || end < start || hours === undefined) return null;
    for (let day = start; day <= end; day++) {
      if (days.has(day)) return null;
      days.set(day, hours);
    }
  }
  if (days.size !== 7) return null;

  for (const row of exceptions.split('\n').map((line) => line.trim()).filter(Boolean)) {
    const match = row.match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(.+)$/u);
    if (!match) return null;
    const key = `${match[3]}-${match[2]}-${match[1]}`;
    const date = new Date(`${key}T00:00:00Z`);
    const hours = interval(match[4]);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== key ||
      hours === undefined || dates.has(key)) return null;
    dates.set(key, hours);
  }
  return { week: days, exceptions: dates };
}

export function writeHoursInputs(inputs: HoursInputs) {
  for (const location of PICKUP_LOCATIONS) {
    if (!parseSchedule(inputs[location.id])) {
      throw new Error(`${location.name}: укажите расписание на все семь дней и проверьте даты исключений.`);
    }
  }
  return JSON.stringify({ version: 1, ...inputs });
}

function formatTime(minutes: number) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function openingStatus(schedule: Schedule | null, now: Date) {
  if (!schedule) return { state: 'unknown', label: 'График уточняйте по телефону' };
  const time = Object.fromEntries(moscowClock.formatToParts(now).map(({ type, value }) => [type, value]));
  const minutes = Number(time.hour) * 60 + Number(time.minute);
  const today = Date.UTC(Number(time.year), Number(time.month) - 1, Number(time.day));
  const hasWeeklyOpening = [...schedule.week.values()].some(Boolean);
  for (let offset = 0; offset <= schedule.exceptions.size + 7; offset++) {
    const date = new Date(today + offset * 86400000);
    const key = date.toISOString().slice(0, 10);
    const weekday = (date.getUTCDay() + 6) % 7;
    const hours = schedule.exceptions.has(key) ? schedule.exceptions.get(key) : schedule.week.get(weekday);
    if (!hours) continue;
    if (offset === 0 && minutes >= hours.opens && minutes < hours.closes) {
      return { state: 'open', label: `Открыто до ${formatTime(hours.closes)}` };
    }
    if (offset > 0 || minutes < hours.opens) {
      const day = offset === 0 ? 'сегодня' : offset === 1 ? 'завтра' :
        offset < 7 ? openingDay[weekday] : `${key.slice(8)}.${key.slice(5, 7)}`;
      return { state: 'closed', label: `Закрыто · откроемся ${day} в ${formatTime(hours.opens)}` };
    }
  }
  if (!hasWeeklyOpening) {
    const next = [...schedule.exceptions.entries()].sort(([a], [b]) => a.localeCompare(b))
      .find(([key, hours]) => hours && key > new Date(today).toISOString().slice(0, 10));
    if (next?.[1]) return { state: 'closed', label: `Закрыто · откроемся ${next[0].slice(8)}.${next[0].slice(5, 7)} в ${formatTime(next[1].opens)}` };
  }
  return { state: 'closed', label: 'Закрыто' };
}
