begin;

-- MAX draft is independent of the public, carry-forward comparison.
create function public.get_max_price_draft()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare output jsonb;
begin
  if (select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin' is distinct from 'true'::jsonb then
    raise insufficient_privilege using message = 'Price draft requires site admin';
  end if;

  with clock as (
    select (now() at time zone 'Europe/Moscow')::date as today
  ), tracked(sort, category_key, detail_key, label) as (
    values (1,'медь','','Медь'),
           (2,'лом - 6% засор','','Чёрный лом (засор 6%)'),
           (3,'алюминий','электротех','Алюминий — Электротех'),
           (4,'алюминий','сортовой','Алюминий — Сортовой'),
           (5,'латунь','','Латунь')
  ), matching as (
    select t.sort,t.detail_key,t.label,p.id,p.unit,p.price,
           count(*) over (partition by t.sort) as matches
    from tracked t join public.prices p
      on regexp_replace(lower(translate(btrim(p.name),'−–—','---')), '\s+', ' ', 'g') = t.category_key
  ), live as (
    select m.sort,m.detail_key,m.label,m.id,m.unit,m.price
    from matching m where m.matches = 1 and m.detail_key = ''
    union all
    select m.sort,m.detail_key,m.label,m.id,m.unit,min(s.price)
    from matching m join public.price_sub_items s
      on s.price_id = m.id and lower(btrim(s.name)) = m.detail_key
    where m.matches = 1 and m.detail_key <> ''
    group by m.sort,m.detail_key,m.label,m.id,m.unit
    having count(*) = 1
  ), positions as (
    select l.*,replace(btrim(l.price),',','.')::numeric as amount
    from live l where btrim(l.price) ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
  ), comparison as (
    select p.sort,p.label,p.unit,p.amount as new_price,
           case when btrim(b.price) ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
                then replace(btrim(b.price),',','.')::numeric end as old_price
    from positions p cross join clock c
    cross join lateral (
      select h.price,h.unit,h.recorded_at,h.id
      from public.price_history h
      where h.price_id = p.id and h.sub_key = p.detail_key and h.recorded_at <= now()
      order by h.recorded_at desc,h.id desc limit 1
    ) latest
    cross join lateral (
      select h.price,h.unit,h.recorded_at,h.id
      from public.price_history h
      where h.price_id = p.id and h.sub_key = p.detail_key and h.recorded_at <= now()
      -- Prefer the last value before today; if absent, use the first verified
      -- same-day value, never a guess about a previous day.
      order by (h.recorded_at < (c.today::timestamp at time zone 'Europe/Moscow')) desc,
         case when h.recorded_at < (c.today::timestamp at time zone 'Europe/Moscow') then h.recorded_at end desc,
         case when h.recorded_at < (c.today::timestamp at time zone 'Europe/Moscow') then h.id end desc,
         h.recorded_at,h.id
      limit 1
    ) b
    where latest.recorded_at >= (c.today::timestamp at time zone 'Europe/Moscow')
      and (latest.recorded_at,latest.id) > (b.recorded_at,b.id)
      and latest.price is not distinct from p.price and latest.unit is not distinct from p.unit
      and b.unit is not distinct from p.unit
      and not exists (
        select 1 from public.price_history h
        where h.price_id = p.id and h.sub_key = p.detail_key and h.recorded_at <= now()
          and (h.recorded_at,h.id) > (b.recorded_at,b.id)
          and (h.price is null or btrim(h.price) !~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
               or h.unit is distinct from p.unit)
      )
  ), changes as (
    select sort,label,unit,old_price,new_price,
      case when old_price > 0 then round(100 * (new_price - old_price) / old_price,2) end as percent
    from comparison where old_price is not null and old_price <> new_price
  )
  select jsonb_build_object('today',(select today from clock),'items',
      coalesce((select jsonb_agg(to_jsonb(ch) - 'sort' order by sort) from changes ch),'[]'::jsonb))
  into output;
  return output;
end;
$$;

revoke all on function public.get_max_price_draft() from public, anon, authenticated;
grant execute on function public.get_max_price_draft() to authenticated;
commit;
