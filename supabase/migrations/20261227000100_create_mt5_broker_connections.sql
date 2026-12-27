create table if not exists public.mt5_broker_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null unique references public.trading_accounts(id) on delete cascade,
  login text not null,
  server_name text not null,
  investor_password_ciphertext text,
  encryption_version smallint not null default 1,
  status text not null default 'pending' check (status in ('pending','queued','connecting','connected','error','revoked')),
  last_error_code text,
  last_connected_at timestamptz,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.mt5_broker_connections enable row level security;
revoke all on public.mt5_broker_connections from anon, authenticated;
grant select on public.mt5_broker_connections to authenticated;

drop policy if exists "Users can view own MT5 connection metadata" on public.mt5_broker_connections;
create policy "Users can view own MT5 connection metadata"
on public.mt5_broker_connections for select to authenticated
using ((select auth.uid()) = user_id);

comment on table public.mt5_broker_connections is 'Server-side MT5 investor connections. Credentials are application-encrypted; no direct client write access.';
comment on column public.mt5_broker_connections.investor_password_ciphertext is 'AES-256-GCM encrypted investor password; never return this field to client.';
