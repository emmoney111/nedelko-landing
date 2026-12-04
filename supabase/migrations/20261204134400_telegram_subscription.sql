begin;
create table if not exists public.telegram_price_subscription (
  singleton boolean primary key default true check (singleton),
  owner_id text not null check (owner_id ~ '^[1-9][0-9]{0,15}$'),
  trial_until timestamptz not null,
  paid_until timestamptz,
  revision integer not null default 0
);
alter table public.telegram_price_subscription enable row level security;
revoke all on public.telegram_price_subscription from public, anon, authenticated, service_role;

create or replace function public.telegram_price_subscription_state(
  p_actor text, p_revision integer default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.telegram_price_subscription%rowtype;
  t timestamptz := clock_timestamp();
  result text := 'ok';
  deadline timestamptz;
  state text;
begin
  if p_actor is null or p_actor !~ '^[1-9][0-9]{0,15}$' then
    return jsonb_build_object('result','denied');
  end if;
  if p_revision is not null then
    select * into s from public.telegram_price_subscription where singleton for update;
    if not found or p_actor <> s.owner_id then return jsonb_build_object('result','denied'); end if;
    t := clock_timestamp();
    if p_revision = s.revision then
      update public.telegram_price_subscription
        set paid_until = t + interval '720 hours', revision = revision + 1
        where singleton returning * into s;
      result := 'paid';
    else
      result := 'stale';
    end if;
  else
    select * into s from public.telegram_price_subscription where singleton;
    if not found then return jsonb_build_object('result','not_configured'); end if;
  end if;
  deadline := coalesce(s.paid_until, s.trial_until);
  state := case when deadline <= t then 'expired' when s.paid_until is not null then 'paid' else 'trial' end;
  return jsonb_build_object('result',result,'state',state,'deadline',deadline,
    'remaining', greatest(0,ceil(extract(epoch from (deadline - t))))::bigint,
    'can_manage',p_actor = s.owner_id,'revision',case when p_actor = s.owner_id then s.revision end);
end;
$$;
revoke all on function public.telegram_price_subscription_state(text, integer) from public, anon, authenticated;
grant execute on function public.telegram_price_subscription_state(text, integer) to service_role;
commit;
