begin;

-- Read-only catalogue for the isolated Telegram demo, not the public site's price tables.
create function public.read_telegram_test_prices()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(table_key,price),'{}'::jsonb)
  from price_bot_test_private.prices where table_key is not null;
$$;
revoke all on function public.read_telegram_test_prices() from public, anon, authenticated;
grant execute on function public.read_telegram_test_prices() to service_role;

create or replace function public.prepare_telegram_test_batch(p_actor text, p_request_key text, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b price_bot_test_private.batch%rowtype;
  r price_bot_test_private.prices%rowtype;
  e record;
  v text;
  candidate text;
  expected_price text;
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
    for e in select key, value from jsonb_each(p_changes) order by key loop
      if jsonb_typeof(e.value) = 'object' then
        candidate := e.value->>'price';
        expected_price := e.value->>'expected';
        if expected_price is null then return jsonb_build_object('status','invalid'); end if;
      elsif jsonb_typeof(e.value) = 'string' then
        candidate := e.value #>> '{}';
        expected_price := null;
      else return jsonb_build_object('status','invalid');
      end if;
      if e.key !~ '^[0-9]{2}$' or candidate is null or candidate !~ '^[0-9]{1,6}([.,][0-9]{1,2})?$' then
        return jsonb_build_object('status','invalid');
      end if;
      if replace(candidate,',','.')::numeric <= 0 then return jsonb_build_object('status','invalid'); end if;
      select * into r from price_bot_test_private.prices where table_key=e.key;
      if not found then return jsonb_build_object('status','invalid'); end if;
      if expected_price is not null and expected_price <> r.price then
        return jsonb_build_object('status','stale');
      end if;
      v := replace(trim_scale(replace(candidate,',','.')::numeric)::text,'.',',');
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

commit;
