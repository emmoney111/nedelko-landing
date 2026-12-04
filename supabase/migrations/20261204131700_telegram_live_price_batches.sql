begin;

-- Keep the site's public SELECT policies. Only genuine signed-in site admins can write directly.
drop policy if exists "anon_insert_prices" on public.prices;
drop policy if exists "anon_update_prices" on public.prices;
drop policy if exists "anon_delete_prices" on public.prices;
drop policy if exists "anon_insert_sub_items" on public.price_sub_items;
drop policy if exists "anon_update_sub_items" on public.price_sub_items;
drop policy if exists "anon_delete_sub_items" on public.price_sub_items;
revoke insert, update, delete, truncate on public.prices, public.price_sub_items from anon;
grant select on public.prices, public.price_sub_items to anon, authenticated;
grant insert, update, delete on public.prices, public.price_sub_items to authenticated;
create policy price_admin_insert on public.prices for insert to authenticated
  with check (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);
create policy price_admin_update on public.prices for update to authenticated
  using (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb)
  with check (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);
create policy price_admin_delete on public.prices for delete to authenticated
  using (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);
create policy sub_price_admin_insert on public.price_sub_items for insert to authenticated
  with check (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);
create policy sub_price_admin_update on public.price_sub_items for update to authenticated
  using (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb)
  with check (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);
create policy sub_price_admin_delete on public.price_sub_items for delete to authenticated
  using (((select auth.jwt()) -> 'app_metadata' -> 'vacancies_admin') = 'true'::jsonb);

create schema telegram_live_private;
revoke all on schema telegram_live_private from public, anon, authenticated;
create view telegram_live_private.catalog as
  select 'p:'||p.id::text as key, p.id, p.id as group_id, p.name as name, p.name as group_name,
    p.unit, p.price, p.updated_at, p.sort_order as group_order, 0 as sub_rank, 0 as sub_order
  from public.prices p
  union all
  select 's:'||s.id::text, s.id, p.id, s.name, p.name, p.unit, s.price, s.updated_at, p.sort_order, 1, s.sort_order
  from public.price_sub_items s join public.prices p on p.id=s.price_id;

create table telegram_live_private.batch (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  request_key text not null,
  changes jsonb not null,
  expires_at timestamptz not null default (clock_timestamp() + interval '10 minutes'),
  state text not null default 'pending' check (state in ('pending','applied','cancelled','expired','stale')),
  finished_at timestamptz,
  unique (actor,request_key)
);
alter table telegram_live_private.batch enable row level security;
revoke all on telegram_live_private.batch from public, anon, authenticated;

create function public.telegram_live_price_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key',key,'groupId',group_id,
    'label',name,'group',group_name,'price',price,'unit',unit,'sub',sub_rank=1)
    order by group_order,group_id,sub_rank,sub_order,id),'[]'::jsonb)
  from telegram_live_private.catalog;
$$;

create function public.prepare_telegram_live_batch(p_actor text,p_request_key text,p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b telegram_live_private.batch%rowtype;
  r telegram_live_private.catalog%rowtype;
  e record;
  candidate text;
  expected_price text;
  changes jsonb := '[]'::jsonb;
begin
  if p_actor is null or p_actor !~ '^[0-9]{1,20}$'
    or p_request_key is null or p_request_key !~ '^[0-9]{1,20}$'
    or p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    return jsonb_build_object('status','invalid');
  end if;
  if (select count(*) from jsonb_each(p_changes)) not between 1 and 50 then
    return jsonb_build_object('status','invalid');
  end if;
  select * into b from telegram_live_private.batch where actor=p_actor and request_key=p_request_key;
  if not found then
    for e in select key,value from jsonb_each(p_changes) order by key loop
      if jsonb_typeof(e.value)<>'object' then return jsonb_build_object('status','invalid'); end if;
      candidate:=trim(e.value->>'price');
      expected_price:=e.value->>'expected';
      if e.key !~ '^[ps]:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
         or expected_price is null or length(expected_price)>200
         or candidate is null or candidate !~ '^[0-9]{1,6}([.,][0-9]{1,2})?$'
      then return jsonb_build_object('status','invalid'); end if;
      if replace(candidate,',','.')::numeric<=0 then return jsonb_build_object('status','invalid'); end if;
      select * into r from telegram_live_private.catalog where key=e.key;
      if not found or r.price<>expected_price then return jsonb_build_object('status','stale'); end if;
      candidate:=replace(trim_scale(replace(candidate,',','.')::numeric)::text,'.',',');
      if (case when r.price ~ '^[0-9]{1,6}([.,][0-9]{1,2})?$'
        then replace(trim_scale(replace(r.price,',','.')::numeric)::text,'.',',') else r.price end) <> candidate then
        changes:=changes || jsonb_build_array(jsonb_build_object('key',r.key,'groupId',r.group_id,
          'name',r.name,'group',r.group_name,'unit',r.unit,'old_price',r.price,
          'new_price',candidate,'revision',r.updated_at,'sub',r.sub_rank=1));
      end if;
    end loop;
    if jsonb_array_length(changes)=0 then return jsonb_build_object('status','unchanged'); end if;
    insert into telegram_live_private.batch(actor,request_key,changes) values(p_actor,p_request_key,changes)
      on conflict (actor,request_key) do nothing;
    select * into strict b from telegram_live_private.batch where actor=p_actor and request_key=p_request_key;
  end if;
  return jsonb_build_object('status',b.state,'id',b.id,'changes',b.changes);
end $$;

create function public.finish_telegram_live_batch(p_actor text,p_batch_id uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b telegram_live_private.batch%rowtype; terminal text; replay boolean:=true;
begin
  select * into b from telegram_live_private.batch where actor=p_actor and id=p_batch_id for update;
  if not found then return jsonb_build_object('status','not_found'); end if;
  if b.state='pending' then
    replay:=false;
    if clock_timestamp()>=b.expires_at then terminal:='expired';
    elsif p_confirm is not true then terminal:='cancelled';
    else
      -- Lock parents then children in consistent order; ordinary price-history triggers still run.
      perform 1 from public.prices where id in
        (select (x->>'groupId')::uuid from jsonb_array_elements(b.changes) x) order by id for update;
      perform 1 from public.price_sub_items where id in
        (select substring(x->>'key' from 3)::uuid from jsonb_array_elements(b.changes) x where x->>'sub'='true')
        order by id for update;
      if exists (
        select 1 from jsonb_array_elements(b.changes) x
        left join telegram_live_private.catalog r on r.key=x->>'key'
        where r.key is null or r.group_id is distinct from (x->>'groupId')::uuid
          or r.price is distinct from x->>'old_price' or r.updated_at is distinct from (x->>'revision')::timestamptz
          or r.name is distinct from x->>'name' or r.group_name is distinct from x->>'group' or r.unit is distinct from x->>'unit'
      ) then terminal:='stale';
      else
        update public.prices r set price=x->>'new_price' from jsonb_array_elements(b.changes) x where 'p:'||r.id::text=x->>'key';
        update public.price_sub_items r set price=x->>'new_price' from jsonb_array_elements(b.changes) x where 's:'||r.id::text=x->>'key';
        terminal:='applied';
      end if;
    end if;
    update telegram_live_private.batch set state=terminal, finished_at=clock_timestamp() where id=b.id;
  else terminal:=b.state;
  end if;
  return jsonb_build_object('status',terminal,'replay',replay,'count',jsonb_array_length(b.changes));
end $$;

revoke all on function public.telegram_live_price_catalog(),public.prepare_telegram_live_batch(text,text,jsonb),
  public.finish_telegram_live_batch(text,uuid,boolean) from public, anon, authenticated;
grant execute on function public.telegram_live_price_catalog(),public.prepare_telegram_live_batch(text,text,jsonb),
  public.finish_telegram_live_batch(text,uuid,boolean) to service_role;
commit;
