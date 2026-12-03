-- Import two verified on-site observations from the owner's copper price update.
-- Times record when each value was verified; no price is invented for an earlier calendar day.
begin;
set local lock_timeout = '4s';

do $$
declare copper_id uuid;
begin
  select id into strict copper_id from public.prices
  where name = 'Медь' and unit = '₽/кг';
  insert into public.price_history(price_id, sub_key, price, unit, recorded_at)
  select copper_id, '', sample.price, '₽/кг', sample.observed_at
  from (values
    ('765', '2026-12-03T22:48:31Z'::timestamptz),
    ('785', '2026-12-03T22:52:48Z'::timestamptz)
  ) as sample(price, observed_at)
  where not exists (
    select 1 from public.price_history h
    where h.price_id = copper_id and h.sub_key = '' and h.recorded_at = sample.observed_at
  );
end;
$$;

-- If two prices were observed on the first day, compare them without
-- claiming that the first observation was the previous calendar day's close.
create or replace function public.get_daily_price_increases()
returns jsonb language sql stable security definer set search_path = '' as $$
  with clock as (
    select (now() at time zone 'Europe/Moscow')::date as today
  ), live as (
    select p.id as price_id, ''::text as sub_key, p.name, null::text as detail, p.unit, p.price
    from public.prices p
    union all
    select p.id, lower(btrim(s.name)), p.name, min(s.name), p.unit, min(s.price)
    from public.price_sub_items s join public.prices p on p.id = s.price_id
    where btrim(s.name) <> ''
    group by p.id, lower(btrim(s.name)), p.name, p.unit
    having count(*) = 1
  ), positions as (
    select *, replace(btrim(price), ',', '.')::numeric as current_price
    from live where btrim(price) ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
  ), comparable as (
    select p.price_id::text || ':' || p.sub_key as id, p.name, p.detail, p.unit, p.current_price,
           coalesce(change.before_price, p.current_price) as previous_price,
           change.day as change_date,
           coalesce(change.delta, 0) as delta
    from positions p cross join clock c
    cross join lateral (
      with marks as (
        select (h.recorded_at at time zone 'Europe/Moscow')::date as day, h.id, h.recorded_at, h.unit,
               case when btrim(h.price) ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
                 then replace(btrim(h.price), ',', '.')::numeric end as amount
        from public.price_history h
        where h.price_id = p.price_id and h.sub_key = p.sub_key
          and h.recorded_at <= now()
      ), daily as (
        select distinct on (day) day, amount, unit
        from marks order by day, recorded_at desc, id desc
      ), series as (
        select d.day, d.amount,
          case when lag(d.day) over (order by d.day) is not null
            then lag(d.amount) over (order by d.day)
            else (
              select m.amount from marks m
              where m.day = d.day and m.unit is not distinct from d.unit
              order by m.recorded_at, m.id limit 1
            )
          end as before_price
        from daily d where d.day > coalesce(
          (select max(day) from daily where amount is null or unit is distinct from p.unit),
          '-infinity'::date
        )
      )
      select
        (select count(*) > 0 from series where day < c.today and amount > 0) as has_baseline,
        (select day from series where before_price > 0 and amount <> before_price order by day desc limit 1) as change_day,
        (select before_price from series where before_price > 0 and amount <> before_price order by day desc limit 1) as before_price,
        (select (amount - before_price) / before_price from series
         where before_price > 0 and amount <> before_price order by day desc limit 1) as delta
    ) latest
    cross join lateral (select latest.change_day as day, latest.before_price, latest.delta) change
    where latest.has_baseline or latest.change_day is not null
  ), ranked as (
    select id, name, detail, unit, current_price, previous_price, change_date,
           round(100 * delta, 2) as percent, delta
    from comparable
    where delta >= 0
    order by delta desc, change_date desc nulls last, name, detail nulls first, id
    limit 5
  )
  select jsonb_build_object(
    'has_history', exists(select 1 from comparable),
    'today', (select today from clock),
    'items', coalesce(
      (select jsonb_agg(to_jsonb(r) - 'delta' order by r.delta desc, r.change_date desc nulls last,
              r.name, r.detail nulls first, r.id) from ranked r),
      '[]'::jsonb
    )
  );
$$;

commit;
