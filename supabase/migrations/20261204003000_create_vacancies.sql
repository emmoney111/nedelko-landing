begin;

create table public.vacancies (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  location text not null default '' check (char_length(location) <= 120),
  salary text not null default '' check (char_length(salary) <= 120),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.vacancies enable row level security;

revoke all on public.vacancies from public, anon, authenticated;
grant select on public.vacancies to anon, authenticated;
grant insert (title, location, salary, description, is_open),
      update (title, location, salary, description, is_open)
  on public.vacancies to authenticated;

create policy "Visitors can read open vacancies"
  on public.vacancies for select to anon, authenticated
  using (is_open);

create policy "Vacancy admins can see all vacancies"
  on public.vacancies for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);

create policy "Vacancy admins can create vacancies"
  on public.vacancies for insert to authenticated
  with check (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);

create policy "Vacancy admins can update vacancies"
  on public.vacancies for update to authenticated
  using (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb)
  with check (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);

create index vacancies_public_created_idx
  on public.vacancies (created_at desc) where is_open;

commit;
