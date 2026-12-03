-- Track published prices (including sub-items) from installation onward.
begin;
set local lock_timeout = '4s';
lock table public.prices, public.price_sub_items in share row exclusive mode;

create table public.price_history (
  id bigint generated always as identity primary key,
  price_id uuid not null,
  sub_key text not null default '',
  price text,
  unit text,
  recorded_at timestamptz not null default clock_timestamp()
);
alter table public.price_history enable row level security;
revoke all on table public.price_history from public, anon, authenticated;
create index price_history_lookup_idx
  on public.price_history (price_id, sub_key, recorded_at desc, id desc);

-- A sub-item is identified by its category and case-insensitive trimmed label.
-- Duplicates or deletions are recorded without a price, not guessed.
create function public.capture_price_sub_key(category_id uuid, item_key text)
returns void language sql set search_path = '' as $$
  insert into public.price_history(price_id, sub_key, price, unit)
  select p.id, item_key, case when count(s.id) = 1 then min(s.price) end, p.unit
  from public.prices p
  left join public.price_sub_items s on s.price_id = p.id and lower(btrim(s.name)) = item_key
  where p.id = category_id and item_key <> ''
  group by p.id, p.unit;
$$;
revoke execute on function public.capture_price_sub_key(uuid, text) from public, anon, authenticated;

create function public.capture_price_history()
returns trigger language plpgsql security definer set search_path = '' as $$
declare item_key text;
begin
  if tg_op = 'UPDATE' then
    if old.price is not distinct from new.price and old.unit is not distinct from new.unit then
      return new;
    end if;
    if old.unit is distinct from new.unit then
      for item_key in
        select distinct lower(btrim(s.name)) from public.price_sub_items s where s.price_id = new.id
      loop
        perform public.capture_price_sub_key(new.id, item_key);
      end loop;
    end if;
  end if;
  insert into public.price_history(price_id, price, unit)
  values (new.id, new.price, new.unit);
  return new;
end;
$$;
revoke execute on function public.capture_price_history() from public, anon, authenticated;

create function public.capture_sub_price_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.capture_price_sub_key(old.price_id, lower(btrim(old.name)));
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.price_id is distinct from new.price_id
       or lower(btrim(old.name)) is distinct from lower(btrim(new.name)) then
      perform public.capture_price_sub_key(old.price_id, lower(btrim(old.name)));
    elsif old.price is not distinct from new.price then
      return new;
    end if;
  end if;
  perform public.capture_price_sub_key(new.price_id, lower(btrim(new.name)));
  return new;
end;
$$;
revoke execute on function public.capture_sub_price_history() from public, anon, authenticated;

insert into public.price_history(price_id, price, unit)
select id, price, unit from public.prices;
insert into public.price_history(price_id, sub_key, price, unit)
select p.id, lower(btrim(s.name)), case when count(*) = 1 then min(s.price) end, p.unit
from public.price_sub_items s join public.prices p on p.id = s.price_id
where btrim(s.name) <> ''
group by p.id, lower(btrim(s.name)), p.unit;

create trigger capture_price_history after insert or update of price, unit on public.prices
for each row execute function public.capture_price_history();
create trigger capture_sub_price_history after insert or update of price, name, price_id or delete
on public.price_sub_items for each row execute function public.capture_sub_price_history();

create function public.get_daily_price_increases()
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
        select day, amount, lag(amount) over (order by day) as before_price
        from daily where day > coalesce(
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
    where latest.has_baseline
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

revoke execute on function public.get_daily_price_increases() from public, anon, authenticated;
grant execute on function public.get_daily_price_increases() to anon, authenticated;
commit;
