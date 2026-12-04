import { useEffect, useRef, useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { adminClient } from '../lib/admin-session';
import { makeMaxPost, moscowDate, parseMaxDraft } from '../lib/max-price-draft';
import type { PriceWithSubs } from '../lib/types';

type State = { status: 'loading' | 'error' } | { status: 'ready'; day: string; post: string };

export default function MaxPriceDraft({ prices }: { prices: PriceWithSubs[] | null }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [refresh, setRefresh] = useState(0);
  const [feedback, setFeedback] = useState('');
  const textarea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setFeedback('');
    setState({ status: 'loading' });
    async function load() {
      try {
        const { data, error } = await adminClient.rpc('get_max_price_draft').abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error) throw error;
        const draft = parseMaxDraft(data);
        setState({ status: 'ready', day: draft.today, post: makeMaxPost(draft) });
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' });
      }
    }
    void load();
    return () => controller.abort();
  }, [prices, refresh]);

  async function copyPost() {
    if (state.status !== 'ready' || !state.post) return;
    if (state.day !== moscowDate()) {
      setRefresh((n) => n + 1);
      return;
    }
    try {
      await navigator.clipboard.writeText(state.post);
      setFeedback('Скопировано. Теперь можно вставить текст в канал MAX.');
    } catch {
      textarea.current?.focus();
      textarea.current?.select();
      setFeedback('Автокопирование недоступно. Скопируйте текст из поля вручную.');
    }
  }

  return (
    <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5" aria-labelledby="max-draft-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="max-draft-title" className="font-display text-xl font-bold">Пост для MAX</h2>
        <button type="button" onClick={() => setRefresh((n) => n + 1)}
          className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm hover:bg-white/10">
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Обновить черновик
        </button>
      </div>
      <p className="mt-2 text-sm text-gray-400">
        Изменения за сегодня по Москве. Ничего не публикуется автоматически.
      </p>
      {state.status === 'ready' && state.post ? (
        <textarea ref={textarea} readOnly rows={Math.min(10, state.post.split('\n').length + 1)}
          aria-label="Текст поста для MAX" value={state.post}
          className="mt-3 w-full rounded-xl border border-white/10 bg-black/50 p-3 text-base text-gray-100 sm:text-sm" />
      ) : (
        <p className="mt-3 text-sm text-gray-300" role="status">
          {state.status === 'loading' ? 'Готовим черновик…' : state.status === 'error'
            ? 'Не удалось получить историю цен. Нажмите «Обновить черновик».'
            : 'Сегодня по отслеживаемым позициям нет изменений.'}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void copyPost()}
          disabled={state.status !== 'ready' || !state.post}
          className="inline-flex items-center gap-2 rounded-xl bg-accent-500 px-4 py-2 text-sm font-semibold text-white hover:bg-accent-600 disabled:opacity-40">
          <Copy className="h-4 w-4" aria-hidden="true" /> Скопировать пост для MAX
        </button>
        <p className="text-sm text-gray-300" role="status">{feedback}</p>
      </div>
    </section>
  );
}
