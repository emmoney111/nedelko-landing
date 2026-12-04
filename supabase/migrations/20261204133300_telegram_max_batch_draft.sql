begin;

-- Append draft data only to the scoped result of a newly confirmed price update.
create or replace function public.finish_telegram_live_batch(p_actor text,p_batch_id uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b telegram_live_private.batch%rowtype; terminal text; replay boolean:=true; max_changes jsonb:='[]'::jsonb;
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
  if terminal='applied' and not replay then
    with targets(sort, group_name, sub_name, label) as (
      values (1,'медь','','Медь'),
             (2,'лом - 6% засор','','Чёрный лом'),
             (3,'алюминий','электротех','Алюминий — Электротех'),
             (4,'алюминий','сортовой','Алюминий — Сортовой'),
             (5,'латунь','','Латунь')
    ), rows as (
      select t.sort,t.label,x->>'old_price' as old_price,x->>'new_price' as new_price,x->>'unit' as unit
      from jsonb_array_elements(b.changes) x
      join targets t on regexp_replace(lower(translate(btrim(x->>'group'),'−–—','---')), '\s+', ' ', 'g')=t.group_name
        and (case when x->>'sub'='true' then lower(btrim(x->>'name')) else '' end)=t.sub_name
      where x->>'unit'='₽/кг' and btrim(x->>'old_price') ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
        and btrim(x->>'new_price') ~ '^[0-9]{1,12}([,.][0-9]{1,6})?$'
    ), unambiguous as (
      select sort,label,min(btrim(old_price)) old_price,min(btrim(new_price)) new_price,min(unit) unit
      from rows group by sort,label having count(*)=1
    )
    select coalesce(jsonb_agg(to_jsonb(ch)-'sort' order by sort),'[]'::jsonb) into max_changes
    from unambiguous ch;
  end if;
  return jsonb_build_object('status',terminal,'replay',replay,'count',jsonb_array_length(b.changes),'max_changes',max_changes);
end $$;

commit;
