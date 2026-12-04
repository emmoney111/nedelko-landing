begin;

-- Only the trusted messenger adapter uses these records. No visitor access.
create schema if not exists price_bot_test_private;
revoke all on schema price_bot_test_private from public, anon, authenticated;

-- Test-only state: no reference to the site's live price, price history or notification tables.
create table price_bot_test_private.prices (
  id uuid primary key,
  name text not null,
  price text not null,
  unit text not null default '₽/кг',
  updated_at timestamptz not null default clock_timestamp()
);
revoke all on table price_bot_test_private.prices from public, anon, authenticated;
insert into price_bot_test_private.prices (id, name, price)
values ('5cf631dc-46d8-4705-84d5-a017a08020a1', 'Медь', '785');

create table price_bot_test_private.pending (
  id uuid primary key default gen_random_uuid(),
  messenger text not null check (messenger in ('telegram')),
  actor text not null check (char_length(actor) between 1 and 80),
  request_key text not null check (char_length(request_key) between 1 and 160),
  price_id uuid not null,
  price_name text not null,
  unit text not null,
  old_price text not null,
  old_updated_at timestamptz not null,
  new_price text not null check (new_price ~ '^[0-9]{1,6}([.,][0-9]{1,2})?$'),
  expires_at timestamptz not null default (clock_timestamp() + interval '10 minutes'),
  state text not null default 'pending' check (state in ('pending','applied','cancelled','expired','stale')),
  finished_at timestamptz,
  unique (messenger, actor, request_key)
);
revoke all on table price_bot_test_private.pending from public, anon, authenticated;

create function public.prepare_bot_test_price(
  p_messenger text, p_actor text, p_request_key text, p_price_id uuid, p_price text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  target price_bot_test_private.prices%rowtype;
  proposal price_bot_test_private.pending%rowtype;
  normalized_price text;
begin
  if p_price is null or p_price !~ '^[0-9]{1,6}([.,][0-9]{1,2})?$' then
    return jsonb_build_object('status', 'invalid');
  end if;
  normalized_price := replace(p_price, '.', ',');
  select * into proposal from price_bot_test_private.pending
   where messenger = p_messenger and actor = p_actor and request_key = p_request_key;
  if not found then
    select * into target from price_bot_test_private.prices where id = p_price_id;
    if not found then return jsonb_build_object('status', 'not_found'); end if;
    if target.price = normalized_price then return jsonb_build_object('status', 'unchanged'); end if;
    insert into price_bot_test_private.pending
      (messenger,actor,request_key,price_id,price_name,unit,old_price,old_updated_at,new_price)
      values (p_messenger,p_actor,p_request_key,target.id,target.name,target.unit,target.price,target.updated_at,normalized_price)
      on conflict (messenger, actor, request_key) do nothing;
    select * into strict proposal from price_bot_test_private.pending
     where messenger = p_messenger and actor = p_actor and request_key = p_request_key;
  end if;
  return jsonb_build_object('status', proposal.state, 'id', proposal.id, 'name', proposal.price_name,
    'unit', proposal.unit, 'old_price', proposal.old_price, 'new_price', proposal.new_price,
    'expires_at', proposal.expires_at);
end;
$$;

create function public.finish_bot_test_price(
  p_messenger text, p_actor text, p_proposal_id uuid, p_confirm boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  proposal price_bot_test_private.pending%rowtype;
  result_state text;
  replay boolean := true;
begin
  select * into proposal from price_bot_test_private.pending
   where id = p_proposal_id and messenger = p_messenger and actor = p_actor for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  result_state := proposal.state;
  if proposal.state = 'pending' then
    replay := false;
    if clock_timestamp() >= proposal.expires_at then
      result_state := 'expired';
    elsif p_confirm is not true then
      result_state := 'cancelled';
    else
      update price_bot_test_private.prices set price = proposal.new_price, updated_at = clock_timestamp()
       where id = proposal.price_id and updated_at = proposal.old_updated_at
         and name = proposal.price_name and unit = proposal.unit and price = proposal.old_price;
      result_state := case when found then 'applied' else 'stale' end;
    end if;
    update price_bot_test_private.pending set state = result_state, finished_at = clock_timestamp()
     where id = proposal.id;
  end if;
  return jsonb_build_object('status', result_state, 'replay', replay, 'name', proposal.price_name,
    'unit', proposal.unit, 'old_price', proposal.old_price, 'new_price', proposal.new_price);
end;
$$;

revoke all on function public.prepare_bot_test_price(text,text,text,uuid,text) from public, anon, authenticated;
revoke all on function public.finish_bot_test_price(text,text,uuid,boolean) from public, anon, authenticated;
grant execute on function public.prepare_bot_test_price(text,text,text,uuid,text),
  public.finish_bot_test_price(text,text,uuid,boolean) to service_role;
commit;
