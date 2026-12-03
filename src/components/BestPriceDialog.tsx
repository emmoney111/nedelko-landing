import { useId, useRef, useState } from 'react';
import { TrendingUp, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface Increase {
  id: string;
  name: string;
  detail: string | null;
  change_date: string | null;
  unit: string;
  previous_price: number;
  current_price: number;
  percent: number;
}

type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; hasHistory: boolean; today: string; items: Increase[] };

const currency = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 });
const percentFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function changeLabel(date: string, today: string) {
  if (date === today) return 'Изменение сегодня';
  const yesterday = new Date(today + 'T00:00:00Z');
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (date === yesterday.toISOString().slice(0, 10)) return 'Изменение вчера';
  return 'Изменение ' + dayFormat.format(new Date(date + 'T00:00:00Z'));
}

function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value + 'T00:00:00Z'));
}

function isIncrease(value: unknown): value is Increase {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Increase>;
  return typeof item.id === 'string' && typeof item.name === 'string' && typeof item.unit === 'string'
    && (item.detail === null || typeof item.detail === 'string')
    && (item.change_date === null || isDay(item.change_date))
    && typeof item.previous_price === 'number' && Number.isFinite(item.previous_price)
    && typeof item.current_price === 'number' && Number.isFinite(item.current_price)
    && typeof item.percent === 'number' && Number.isFinite(item.percent);
}

export default function BestPriceDialog() {
  const titleId = useId();
  const descriptionId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = async () => {
    const id = ++request.current;
    setState({ kind: 'loading' });
    try {
      const { data, error } = await supabase.rpc('get_daily_price_increases')
        .abortSignal(AbortSignal.timeout(8000));
      if (id !== request.current) return;
      if (error || typeof data?.has_history !== 'boolean' || !isDay(data.today)
        || !Array.isArray(data.items) || !data.items.every(isIncrease)) {
        setState({ kind: 'error' });
        return;
      }
      setState({ kind: 'ready', hasHistory: data.has_history, today: data.today, items: data.items.slice(0, 5) });
    } catch {
      if (id === request.current) setState({ kind: 'error' });
    }
  };

  return (
    <>
      <button
        type="button" ref={trigger} aria-haspopup="dialog"
        onClick={() => { dialog.current?.showModal(); void load(); }}
        className="mb-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-accent-500/60 bg-accent-500/10 px-4 py-3 font-semibold text-accent-400 transition hover:bg-accent-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-400 sm:w-auto"
      >
        <TrendingUp className="h-5 w-5" aria-hidden="true" />
        Проверить лучшую цену
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
        onClose={() => { ++request.current; trigger.current?.focus(); }}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-zinc-950 p-0 text-white shadow-2xl backdrop:bg-black/70"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h3 id={titleId} className="font-display text-xl font-bold sm:text-2xl">Изменения цен</h3>
            <button type="button" aria-label="Закрыть" onClick={() => dialog.current?.close()}
              className="rounded-lg p-2 text-gray-300 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <p id={descriptionId} className="mt-1 text-sm text-gray-400">
            До пяти цен и подцен. Подорожавшие позиции выше. Если новых изменений нет,
            показываем последнее изменение и его дату по Москве.
          </p>
          <div className="mt-5" aria-live="polite">
            {state.kind === 'loading' && <p className="text-sm text-gray-300">Проверяем цены…</p>}
            {state.kind === 'error' && (
              <>
                <p className="text-sm text-gray-300">Не удалось загрузить изменения цен.</p>
                <button type="button" onClick={() => void load()}
                  className="mt-3 rounded-lg border border-accent-500/60 px-3 py-2 text-sm text-accent-400">Повторить</button>
              </>
            )}
            {state.kind === 'ready' && !state.hasHistory && (
              <p className="text-sm text-gray-300">Пока нет данных за предыдущие дни. Сравнение появится, когда накопится история цен.</p>
            )}
            {state.kind === 'ready' && state.hasHistory && state.items.length === 0 && (
              <p className="text-sm text-gray-300">Среди сопоставимых цен нет позиций с ростом или без изменений.</p>
            )}
            {state.kind === 'ready' && state.items.length > 0 && (
              <ul className="divide-y divide-white/10 rounded-xl border border-white/10">
                {state.items.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-3">
                    <div className="min-w-0">
                      <p className="break-words font-semibold">{row.detail ? row.name + ' · ' + row.detail : row.name}</p>
                      <p className="text-sm text-gray-400">
                        {row.change_date && <>{currency.format(row.previous_price)} → </>}{currency.format(row.current_price)} {row.unit}
                      </p>
                      <p className="text-xs text-gray-400">
                        {row.change_date ? changeLabel(row.change_date, state.today) : 'Без изменений за время наблюдения'}
                      </p>
                    </div>
                    <span className={'rounded-full px-2.5 py-1 text-sm font-bold ' + (row.change_date ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-gray-300')}>
                      {!row.change_date ? '0%' : row.percent === 0 ? '< +0,01%' : '+' + percentFormat.format(row.percent) + '%'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
