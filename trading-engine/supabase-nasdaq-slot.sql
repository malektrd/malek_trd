-- MALEK TRD: atomic single-NASDAQ execution slot.
-- Run this migration in the Supabase SQL Editor before deploying api/trading-router.js.
-- The table stores a single slot per configured account key. Futures and CFD share it.

create table if not exists public.malek_nasdaq_processed_signals (
  account_key text not null,
  signal_id text not null,
  source text not null,
  processed_at timestamptz not null default now(),
  primary key (account_key, signal_id),
  constraint malek_nasdaq_processed_source_check
    check (source in ('NASDAQ Futures (NQ/MNQ)', 'NASDAQ CFD (US100/NAS100)'))
);

create table if not exists public.malek_nasdaq_execution_slots (
  account_key text primary key,
  is_active boolean not null default false,
  active_source text,
  active_signal_id text,
  active_symbol text,
  active_direction text,
  last_signal_id text,
  updated_at timestamptz not null default now(),
  constraint malek_nasdaq_source_check
    check (active_source is null or active_source in ('NASDAQ Futures (NQ/MNQ)', 'NASDAQ CFD (US100/NAS100)')),
  constraint malek_nasdaq_direction_check
    check (active_direction is null or active_direction in ('buy', 'sell'))
);

alter table public.malek_nasdaq_execution_slots enable row level security;
alter table public.malek_nasdaq_processed_signals enable row level security;

revoke all on public.malek_nasdaq_execution_slots from anon, authenticated;
revoke all on public.malek_nasdaq_processed_signals from anon, authenticated;
grant select, insert, update on public.malek_nasdaq_execution_slots to service_role;
grant select, insert on public.malek_nasdaq_processed_signals to service_role;

create or replace function public.claim_nasdaq_slot(
  p_account_key text,
  p_source text,
  p_signal_id text,
  p_symbol text,
  p_direction text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  slot public.malek_nasdaq_execution_slots%rowtype;
begin
  if p_account_key is null or length(p_account_key) not between 1 and 80
     or p_source not in ('NASDAQ Futures (NQ/MNQ)', 'NASDAQ CFD (US100/NAS100)')
     or p_signal_id is null or length(p_signal_id) not between 3 and 160
     or p_symbol is null or length(p_symbol) not between 1 and 80
     or p_direction not in ('buy', 'sell') then
    raise exception 'Invalid NASDAQ slot request';
  end if;

  insert into public.malek_nasdaq_execution_slots(account_key)
  values (p_account_key)
  on conflict (account_key) do nothing;

  select * into slot
  from public.malek_nasdaq_execution_slots
  where account_key = p_account_key
  for update;

  if exists (
    select 1 from public.malek_nasdaq_processed_signals
    where account_key = p_account_key and signal_id = p_signal_id
  ) then
    return jsonb_build_object('accepted', false, 'reason', 'duplicate_signal');
  end if;

  -- Consume every first-seen signal, including a rejected competing signal,
  -- so an old alert cannot become executable later when the slot is freed.
  insert into public.malek_nasdaq_processed_signals(account_key, signal_id, source)
  values (p_account_key, p_signal_id, p_source);

  if slot.is_active then
    return jsonb_build_object(
      'accepted', false,
      'reason', 'nasdaq_slot_occupied',
      'active_source', slot.active_source,
      'active_symbol', slot.active_symbol
    );
  end if;

  update public.malek_nasdaq_execution_slots
  set is_active = true,
      active_source = p_source,
      active_signal_id = p_signal_id,
      active_symbol = p_symbol,
      active_direction = p_direction,
      last_signal_id = p_signal_id,
      updated_at = now()
  where account_key = p_account_key;

  return jsonb_build_object(
    'accepted', true,
    'reason', 'slot_claimed',
    'source', p_source,
    'symbol', p_symbol,
    'direction', p_direction,
    'signal_id', p_signal_id
  );
end;
$$;

create or replace function public.release_nasdaq_slot(
  p_account_key text,
  p_source text,
  p_signal_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  slot public.malek_nasdaq_execution_slots%rowtype;
begin
  select * into slot
  from public.malek_nasdaq_execution_slots
  where account_key = p_account_key
  for update;

  if not found or not slot.is_active then
    return jsonb_build_object('released', false, 'reason', 'slot_not_active');
  end if;

  if slot.active_source <> p_source or slot.active_signal_id <> p_signal_id then
    return jsonb_build_object('released', false, 'reason', 'signal_does_not_own_slot');
  end if;

  update public.malek_nasdaq_execution_slots
  set is_active = false,
      active_source = null,
      active_signal_id = null,
      active_symbol = null,
      active_direction = null,
      updated_at = now()
  where account_key = p_account_key;

  return jsonb_build_object('released', true, 'reason', 'slot_released');
end;
$$;

revoke all on function public.claim_nasdaq_slot(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.release_nasdaq_slot(text, text, text) from public, anon, authenticated;
grant execute on function public.claim_nasdaq_slot(text, text, text, text, text) to service_role;
grant execute on function public.release_nasdaq_slot(text, text, text) to service_role;
