import { useEffect, useState } from 'react';
import { Briefcase, Phone } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { VACANCIES_EMPTY, VACANCY_COLUMNS, type Vacancy } from '../lib/vacancies';

export default function VacanciesSection({ phone }: { phone: string }) {
  const [vacancies, setVacancies] = useState<Vacancy[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await supabase.from('vacancies')
          .select(VACANCY_COLUMNS).eq('is_open', true)
          .order('created_at', { ascending: false }).abortSignal(controller.signal);
        if (!controller.signal.aborted) {
          if (error) setError(true);
          else setVacancies(data);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return (
    <section id="vacancies" className="scroll-mt-24 py-16 sm:py-24 bg-white/[0.025]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h1 className="flex items-center gap-3 font-display text-3xl font-bold sm:text-4xl">
          <Briefcase className="h-7 w-7 text-accent-500" aria-hidden="true" />
          Вакансии
        </h1>
        <div className="mt-6" aria-live="polite">
          {error ? (
            <p className="text-gray-300">Не удалось загрузить вакансии. Обновите страницу или позвоните нам.</p>
          ) : !vacancies ? (
            <p className="text-gray-400">Загружаем вакансии…</p>
          ) : vacancies.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-gray-300">{VACANCIES_EMPTY}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {vacancies.map((vacancy) => (
                <article key={vacancy.id} className="min-w-0 break-words rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                  <h2 className="text-xl font-semibold">{vacancy.title}</h2>
                  {(vacancy.location || vacancy.salary) && (
                    <p className="mt-2 text-sm text-accent-400">{[vacancy.location, vacancy.salary].filter(Boolean).join(' · ')}</p>
                  )}
                  <p className="mt-3 whitespace-pre-wrap text-sm text-gray-300">{vacancy.description}</p>
                  {phone && (
                    <a href={`tel:${phone}`} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-accent-500/60 px-4 py-2 text-sm font-medium hover:bg-accent-500/15">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      Позвонить по вакансии
                    </a>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
