import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Plus } from 'lucide-react';
import AdminLayout from './AdminLayout';
import { useAuth } from '../hooks/useAuth';
import { adminClient } from '../lib/admin-session';
import { VACANCY_COLUMNS, type Vacancy, type VacancyDraft } from '../lib/vacancies';

const INITIAL: VacancyDraft = { title: '', location: '', salary: '', description: '', is_open: true };
const fieldClass = 'mt-2 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-white';
const buttonClass = 'rounded-xl border border-white/20 px-4 py-2 text-sm font-medium disabled:opacity-50';

export default function AdminVacancies() {
  const { vacanciesAdmin, checking, logout } = useAuth();

  return (
    <AdminLayout>
      <h1 className="mb-2 flex items-center gap-3 font-display text-3xl font-bold">
        <Briefcase className="h-7 w-7 text-accent-500" aria-hidden="true" />
        Вакансии
      </h1>
      {checking ? <p className="text-gray-400">Проверяем доступ…</p> : vacanciesAdmin ? <VacancyEditor /> : (
        <div className="mt-4 max-w-xl rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <p>Публиковать вакансии может только администратор с защищённым доступом.</p>
          <p className="mt-2 text-sm text-gray-400">Войдите с новым паролем через обычный вход в админку.</p>
          <Link to="/login" onClick={logout} className="mt-4 inline-block underline">Перейти ко входу</Link>
        </div>
      )}
    </AdminLayout>
  );
}

function VacancyEditor() {
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [draft, setDraft] = useState(INITIAL);
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await adminClient.from('vacancies')
          .select(VACANCY_COLUMNS).order('created_at', { ascending: false }).abortSignal(controller.signal);
        if (!controller.signal.aborted) {
          if (error) setError('Не удалось загрузить список вакансий.');
          else setVacancies(data);
        }
      } catch {
        if (!controller.signal.aborted) setError('Не удалось загрузить список вакансий.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  function reset() {
    setEditId(null);
    setDraft(INITIAL);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    const payload = {
      ...draft, title: draft.title.trim(), description: draft.description.trim(),
      location: draft.location.trim(), salary: draft.salary.trim(),
    };
    if (!payload.title || !payload.description) {
      setError('Укажите название и описание вакансии.');
      return;
    }
    setBusy(true);
    try {
      const table = adminClient.from('vacancies');
      const mutation = editId ? table.update(payload).eq('id', editId) : table.insert(payload);
      const { data, error } = await mutation.select(VACANCY_COLUMNS).single();
      if (error) throw error;
      setVacancies((current) => editId ? current.map((item) => item.id === editId ? data : item) : [data, ...current]);
      const message = payload.is_open ? 'Вакансия опубликована.' : 'Вакансия сохранена и скрыта с сайта.';
      reset();
      setNotice(message);
    } catch {
      setError('Не удалось сохранить вакансию. Проверьте доступ и попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: Vacancy) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data, error } = await adminClient.from('vacancies').update({ is_open: !item.is_open })
        .eq('id', item.id).select(VACANCY_COLUMNS).single();
      if (error) throw error;
      setVacancies((all) => all.map((v) => v.id === data.id ? data : v));
      if (editId === item.id) setDraft((current) => ({ ...current, is_open: data.is_open }));
      setNotice(data.is_open ? 'Вакансия снова открыта.' : 'Вакансия закрыта и скрыта с сайта.');
    } catch {
      setError('Не удалось изменить статус вакансии.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="mb-5 text-gray-400">Открытые вакансии видны посетителям сайта. Закрытые можно открыть снова.</p>
      <div aria-live="polite">
        {error && <p className="mb-4 text-red-300" role="alert">{error}</p>}
        {notice && <p className="mb-4 text-green-300">{notice}</p>}
      </div>
      <form onSubmit={save} className="max-w-3xl space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Plus className="h-5 w-5 text-accent-500" aria-hidden="true" />
          {editId ? 'Редактировать вакансию' : 'Новая вакансия'}
        </h2>
        <label className="block text-sm">Название
          <input required maxLength={120} className={fieldClass} value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">Город или пункт приёма
            <input maxLength={120} className={fieldClass} value={draft.location}
              onChange={(e) => setDraft({ ...draft, location: e.target.value })} />
          </label>
          <label className="block text-sm">Оплата
            <input maxLength={120} className={fieldClass} value={draft.salary}
              onChange={(e) => setDraft({ ...draft, salary: e.target.value })} />
          </label>
        </div>
        <label className="block text-sm">Описание
          <textarea required maxLength={4000} rows={5} className={fieldClass} value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.is_open}
            onChange={(e) => setDraft({ ...draft, is_open: e.target.checked })} />
          Показывать на сайте
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || loading} className={`${buttonClass} bg-accent-600`}>
            {busy ? 'Сохраняю…' : editId || !draft.is_open ? 'Сохранить' : 'Опубликовать'}
          </button>
          {editId && <button type="button" disabled={busy} onClick={reset} className={buttonClass}>Отмена</button>}
        </div>
      </form>
      <h2 className="mb-3 mt-8 text-xl font-bold">Все вакансии</h2>
      {loading ? <p>Загружаем…</p> : vacancies.length ? (
        <ul className="max-w-3xl space-y-3">
          {vacancies.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-4">
              <div className="min-w-0 break-words">
                <p className="font-semibold">{v.title}</p>
                <p className="text-sm text-gray-400">{v.is_open ? 'Открыта' : 'Скрыта'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} className={buttonClass} onClick={() => {
                  const { id, ...fields } = v;
                  setEditId(id);
                  setDraft(fields);
                  setNotice('');
                }}>Редактировать</button>
                <button type="button" disabled={busy} className={buttonClass} onClick={() => void toggle(v)}>
                  {v.is_open ? 'Закрыть' : 'Открыть'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-gray-400">Вакансии ещё не созданы.</p>}
    </>
  );
}
