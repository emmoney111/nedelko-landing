-- Public price comparisons; write history only through the existing prices table.
-- The initial snapshot is taken now. Do not invent prices for earlier dates.
begin;

lock table public.prices in share row exclusive mode;

create table if not exists public.price_history (
  id bigint generated always as identity primary key,
  price_id uuid not null,
  price text not null,
  unit text not null,
  recorded_at timestamptz not null default clock_timestamp()
);

alter table public.price_history enable row level security;
revoke all on table public.price_history from public, anon, authenticated;

create index if not exists price_history_lookup_idx
  on public.price_history (price_id, recorded_at desc, id desc);

create or replace function public.capture_price_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.price is not distinct from new.price and old.unit is not distinct from new.unit then
      return new;
    end if;
  end if;
  insert into public.price_history (price_id, price, unit)
  values (new.id, new.price, new.unit);
  return new;
end;
$$;
revoke execute on function public.capture_price_history() from public, anon, authenticated;

insert into public.price_history (price_id, price, unit)
select p.id, p.price, p.unit
from public.prices p
where not exists (select 1 from public.price_history h where h.price_id = p.id);

drop trigger if exists capture_price_history on public.prices;
create trigger capture_price_history
after insert or update of price, unit on public.prices
for each row execute function public.capture_price_history();

create or replace function public.get_daily_price_increases()
returns jsonb language sql stable security definer set search_path = '' as $$
  with day_boundary as (
    select date_trunc('day', now() at time zone 'Europe/Moscow') at time zone 'Europe/Moscow' as cutoff
  ), candidates as (
    select p.id, p.name, p.unit,
      case when trim(p.price) ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
        then replace(trim(p.price), ',', '.')::numeric end as current_price,
      case when trim(y.price) ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
        then replace(trim(y.price), ',', '.')::numeric end as previous_price
    from public.prices p
    cross join day_boundary d
    cross join lateral (
      select h.price, h.unit
      from public.price_history h
      where h.price_id = p.id and h.recorded_at < d.cutoff
      order by h.recorded_at desc, h.id desc
      limit 1
    ) y
    where p.unit = y.unit
  ), comparable as (
    select * from candidates where current_price is not null and previous_price > 0
  ), ranked as (
    select *, round(100 * (current_price - previous_price) / previous_price, 2) as percent
    from comparable
    where current_price > previous_price
    order by (current_price - previous_price) / previous_price desc, name, id
    limit 5
  )
  select jsonb_build_object(
    'has_history', exists(select 1 from comparable),
    'items', coalesce(
      (select jsonb_agg(to_jsonb(r) order by (r.current_price - r.previous_price) / r.previous_price desc, r.name, r.id)
       from ranked r), '[]'::jsonb
    )
  );
$$;

revoke execute on function public.get_daily_price_increases() from public, anon, authenticated;
grant execute on function public.get_daily_price_increases() to anon, authenticated;

commit;
