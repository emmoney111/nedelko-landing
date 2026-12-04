begin;
alter table price_bot_test_private.prices add column table_key text unique;
update price_bot_test_private.prices set table_key='01'
where id='5cf631dc-46d8-4705-84d5-a017a08020a1';

-- Demo snapshot only. The copper row retains the price confirmed in the earlier demo.
insert into price_bot_test_private.prices (id, name, price, table_key) values
(gen_random_uuid(), 'Медь / Микс','785','02'),
(gen_random_uuid(), 'Медь / Луженая','720','03'),
(gen_random_uuid(), 'Медь / Колонка','705','04'),
(gen_random_uuid(), 'Медь / Колонка луженая','580','05'),
(gen_random_uuid(), 'Медь / Автопровод','710','06'),
(gen_random_uuid(), 'Медь / Слюда','360','07'),
(gen_random_uuid(), 'Алюминий','90-200','08'),
(gen_random_uuid(), 'Алюминий / Пищевой','192','09'),
(gen_random_uuid(), 'Алюминий / Электротех','197','10'),
(gen_random_uuid(), 'Алюминий / Сортовой','128','11'),
(gen_random_uuid(), 'Алюминий / Моторный','128','12'),
(gen_random_uuid(), 'Алюминий / Литье','128','13'),
(gen_random_uuid(), 'Алюминий / Диски','155','14'),
(gen_random_uuid(), 'Алюминий / Радиаторы','85','15'),
(gen_random_uuid(), 'Алюминий / Банка -4%','110','16'),
(gen_random_uuid(), 'Латунь','525','17'),
(gen_random_uuid(), 'Латунь / Радиатор','510','18'),
(gen_random_uuid(), 'Нержавейка','30','19'),
(gen_random_uuid(), 'Бронза','700','20'),
(gen_random_uuid(), 'Свинец','90','21'),
(gen_random_uuid(), 'Свинец / Самоплав','80','22'),
(gen_random_uuid(), 'Цинк','143','23'),
(gen_random_uuid(), 'Цинк / Сантех','130','24'),
(gen_random_uuid(), 'Лом - 6% засор','14,5','25');

create table price_bot_test_private.batch (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  request_key text not null,
  changes jsonb not null,
  expires_at timestamptz not null default (clock_timestamp() + interval '10 minutes'),
  state text not null default 'pending' check (state in ('pending','applied','cancelled','expired','stale')),
  unique (actor, request_key)
);
alter table price_bot_test_private.batch enable row level security;
revoke all on table price_bot_test_private.batch from public, anon, authenticated;

create function public.prepare_telegram_test_batch(p_actor text, p_request_key text, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b price_bot_test_private.batch%rowtype;
  r price_bot_test_private.prices%rowtype;
  e record;
  v text;
  changes jsonb := '[]'::jsonb;
begin
  if p_actor is null or p_actor !~ '^[0-9]{1,20}$'
    or p_request_key is null or p_request_key !~ '^[0-9]{1,20}$'
    or p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    return jsonb_build_object('status','invalid');
  end if;
  if (select count(*) from jsonb_each(p_changes)) not between 1 and 25 then
    return jsonb_build_object('status','invalid');
  end if;
  select * into b from price_bot_test_private.batch where actor=p_actor and request_key=p_request_key;
  if not found then
    for e in select key, value from jsonb_each_text(p_changes) order by key loop
      if e.key !~ '^[0-9]{2}$' or e.value is null or e.value !~ '^[0-9]{1,6}([.,][0-9]{1,2})?$'
        or replace(e.value,',','.')::numeric <= 0 then return jsonb_build_object('status','invalid'); end if;
      select * into r from price_bot_test_private.prices where table_key=e.key;
      if not found then return jsonb_build_object('status','invalid'); end if;
      v := replace(trim_scale(replace(e.value,',','.')::numeric)::text,'.',',');
      if (case when r.price ~ '^[0-9]{1,6}([.,][0-9]{1,2})?$'
          then replace(trim_scale(replace(r.price,',','.')::numeric)::text,'.',',')
          else r.price end) <> v then
        changes := changes || jsonb_build_array(jsonb_build_object('key',e.key,'id',r.id,'name',r.name,
          'old_price',r.price,'new_price',v,'revision',r.updated_at));
      end if;
    end loop;
    if jsonb_array_length(changes)=0 then return jsonb_build_object('status','unchanged'); end if;
    insert into price_bot_test_private.batch (actor,request_key,changes) values (p_actor,p_request_key,changes)
      on conflict (actor, request_key) do nothing;
    select * into strict b from price_bot_test_private.batch where actor=p_actor and request_key=p_request_key;
  end if;
  return jsonb_build_object('status',b.state,'id',b.id,'changes',b.changes);
end $$;

create function public.finish_telegram_test_batch(p_actor text,p_batch_id uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b price_bot_test_private.batch%rowtype;
  terminal text;
  replay boolean := true;
  locked_count integer;
begin
  select * into b from price_bot_test_private.batch where actor=p_actor and id=p_batch_id for update;
  if not found then return jsonb_build_object('status','not_found'); end if;
  if b.state='pending' then
    replay := false;
    if clock_timestamp()>=b.expires_at then terminal:='expired';
    elsif p_confirm is not true then terminal:='cancelled';
    else
      -- Lock every target row in a fixed order before comparing. All prices are applied together or none are.
      perform 1 from price_bot_test_private.prices
        where id in (select (x->>'id')::uuid from jsonb_array_elements(b.changes) x)
        order by id for update;
      get diagnostics locked_count = row_count;
      if locked_count <> jsonb_array_length(b.changes) or exists (
        select 1 from price_bot_test_private.prices r
        join jsonb_array_elements(b.changes) x on r.id=(x->>'id')::uuid
        where r.updated_at<>(x->>'revision')::timestamptz or r.price<>(x->>'old_price')
      ) then terminal:='stale';
      else
        update price_bot_test_private.prices r set price=x->>'new_price', updated_at=clock_timestamp()
          from jsonb_array_elements(b.changes) x where r.id=(x->>'id')::uuid;
        terminal:='applied';
      end if;
    end if;
    update price_bot_test_private.batch set state=terminal where id=b.id;
  else terminal:=b.state;
  end if;
  return jsonb_build_object('status',terminal,'replay',replay,'count',jsonb_array_length(b.changes));
end $$;

revoke all on function public.prepare_telegram_test_batch(text,text,jsonb), public.finish_telegram_test_batch(text,uuid,boolean)
  from public, anon, authenticated;
grant execute on function public.prepare_telegram_test_batch(text,text,jsonb), public.finish_telegram_test_batch(text,uuid,boolean)
  to service_role;
commit;
