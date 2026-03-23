-- Bet Manager SaaS - setup consolidado e compatível com o frontend atual
-- Execute no SQL Editor do Supabase.

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Tabelas base
-- -----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  onboarding_completed boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  price_monthly numeric(12,2) not null default 0,
  price_yearly numeric(12,2) not null default 0,
  max_operations_per_month integer,
  max_bets_per_month integer,
  max_bets_per_operation integer,
  max_bookmakers integer,
  max_bookmaker_accounts integer,
  reports_enabled boolean not null default true,
  advanced_reports_enabled boolean not null default false,
  export_enabled boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete restrict,
  status text not null default 'active',
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  billing_cycle text not null default 'monthly',
  trial_ends_at timestamptz,
  current_period_starts_at timestamptz,
  current_period_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  billing_type text,
  value numeric(12,2),
  next_due_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_user_id_unique unique (user_id)
);

create index if not exists subscriptions_provider_subscription_id_idx
  on public.subscriptions(provider_subscription_id);

create table if not exists public.bookmakers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  balance numeric(12,2) not null default 0,
  color text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookmakers_user_name_unique unique (user_id, name)
);

create table if not exists public.bookmaker_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bookmaker_id uuid not null references public.bookmakers(id) on delete cascade,
  account_name text not null,
  balance numeric(12,2) not null default 0,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookmaker_accounts_user_bookmaker_name_unique unique (user_id, bookmaker_id, account_name)
);

create table if not exists public.operations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  operation_date date not null default current_date,
  event_name text not null,
  sport text,
  operation_type text,
  status text not null default 'open',
  notes text
);

create index if not exists operations_user_date_idx
  on public.operations(user_id, operation_date desc);

create table if not exists public.bets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  operation_id uuid references public.operations(id) on delete cascade,
  bet_date date not null default current_date,
  bookmaker_id uuid references public.bookmakers(id) on delete set null,
  bookmaker_account_id uuid references public.bookmaker_accounts(id) on delete set null,
  bookmaker_name text,
  event_name text not null,
  sport text,
  market text,
  operation_type text not null default 'simple_bet',
  stake numeric(12,2) not null default 0,
  odds numeric(12,4) not null default 1,
  boosted_percentage numeric(10,2) not null default 0,
  boosted_odds numeric(12,4) not null default 1,
  exchange_commission numeric(10,2) not null default 4.5,
  is_exchange boolean not null default false,
  exchange_side text,
  liability numeric(12,2) not null default 0,
  result text not null default 'pending',
  gross_return numeric(12,2) not null default 0,
  net_profit numeric(12,2) not null default 0,
  cashout_amount numeric(12,2),
  outcome_key text,
  outcome_label text,
  notes text,
  settlement_notes text
);

create index if not exists bets_user_date_idx
  on public.bets(user_id, bet_date desc);
create index if not exists bets_user_operation_idx
  on public.bets(user_id, operation_id);

create table if not exists public.movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  movement_date date not null default current_date,
  bookmaker_id uuid references public.bookmakers(id) on delete set null,
  bookmaker_account_id uuid references public.bookmaker_accounts(id) on delete set null,
  bookmaker_name text,
  type text not null,
  amount numeric(12,2) not null default 0,
  notes text
);

create index if not exists movements_user_date_idx
  on public.movements(user_id, movement_date desc);

create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exchange_commission numeric(10,2) not null default 4.5,
  default_boost_25 numeric(10,2) not null default 25,
  default_boost_30 numeric(10,2) not null default 30,
  default_boost_50 numeric(10,2) not null default 50,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_settings_user_id_unique unique (user_id)
);

-- -----------------------------------------------------------------------------
-- Seeds de planos
-- -----------------------------------------------------------------------------

insert into public.plans (
  code,
  name,
  description,
  price_monthly,
  price_yearly,
  max_operations_per_month,
  max_bets_per_month,
  max_bets_per_operation,
  max_bookmakers,
  max_bookmaker_accounts,
  reports_enabled,
  advanced_reports_enabled,
  export_enabled,
  is_active,
  sort_order
)
values
  (
    'free',
    'Free',
    'Plano gratuito',
    0,
    0,
    3,
    30,
    2,
    3,
    5,
    true,
    false,
    false,
    true,
    1
  ),
  (
    'pro',
    'Pro',
    'Plano profissional',
    29,
    290,
    null,
    null,
    null,
    null,
    null,
    true,
    true,
    true,
    true,
    2
  )
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  price_monthly = excluded.price_monthly,
  price_yearly = excluded.price_yearly,
  max_operations_per_month = excluded.max_operations_per_month,
  max_bets_per_month = excluded.max_bets_per_month,
  max_bets_per_operation = excluded.max_bets_per_operation,
  max_bookmakers = excluded.max_bookmakers,
  max_bookmaker_accounts = excluded.max_bookmaker_accounts,
  reports_enabled = excluded.reports_enabled,
  advanced_reports_enabled = excluded.advanced_reports_enabled,
  export_enabled = excluded.export_enabled,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order,
  updated_at = now();

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', '')
  )
  on conflict (id) do nothing;

  insert into public.app_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create or replace function public.get_plan_for_user(p_user_id uuid)
returns table (
  subscription_id uuid,
  plan_id uuid,
  plan_code text,
  plan_name text,
  subscription_status text,
  provider text,
  billing_cycle text,
  current_period_starts_at timestamptz,
  current_period_ends_at timestamptz,
  cancel_at_period_end boolean,
  cancelled_at timestamptz,
  max_operations_per_month integer,
  max_bets_per_month integer,
  max_bets_per_operation integer,
  max_bookmakers integer,
  max_bookmaker_accounts integer,
  reports_enabled boolean,
  advanced_reports_enabled boolean,
  export_enabled boolean
)
language sql
security definer
set search_path = public
as $$
  with free_plan as (
    select p.*
    from public.plans p
    where p.code = 'free'
    limit 1
  ),
  active_sub as (
    select s.*
    from public.subscriptions s
    where s.user_id = p_user_id
      and s.status in ('trial', 'active', 'past_due')
    order by
      coalesce(s.current_period_ends_at, 'infinity'::timestamptz) desc,
      s.updated_at desc
    limit 1
  )
  select
    s.id as subscription_id,
    coalesce(p.id, fp.id) as plan_id,
    coalesce(p.code, fp.code) as plan_code,
    coalesce(p.name, fp.name) as plan_name,
    coalesce(s.status, 'inactive') as subscription_status,
    s.provider,
    s.billing_cycle,
    s.current_period_starts_at,
    s.current_period_ends_at,
    coalesce(s.cancel_at_period_end, false) as cancel_at_period_end,
    s.cancelled_at,
    coalesce(p.max_operations_per_month, fp.max_operations_per_month) as max_operations_per_month,
    coalesce(p.max_bets_per_month, fp.max_bets_per_month) as max_bets_per_month,
    coalesce(p.max_bets_per_operation, fp.max_bets_per_operation) as max_bets_per_operation,
    coalesce(p.max_bookmakers, fp.max_bookmakers) as max_bookmakers,
    coalesce(p.max_bookmaker_accounts, fp.max_bookmaker_accounts) as max_bookmaker_accounts,
    coalesce(p.reports_enabled, fp.reports_enabled) as reports_enabled,
    coalesce(p.advanced_reports_enabled, fp.advanced_reports_enabled) as advanced_reports_enabled,
    coalesce(p.export_enabled, fp.export_enabled) as export_enabled
  from free_plan fp
  left join active_sub s on true
  left join public.plans p on p.id = s.plan_id;
$$;

create or replace function public.get_my_active_plan()
returns table (
  subscription_id uuid,
  plan_id uuid,
  plan_code text,
  plan_name text,
  subscription_status text,
  provider text,
  billing_cycle text,
  current_period_starts_at timestamptz,
  current_period_ends_at timestamptz,
  cancel_at_period_end boolean,
  cancelled_at timestamptz,
  max_operations_per_month integer,
  max_bets_per_month integer,
  max_bets_per_operation integer,
  max_bookmakers integer,
  max_bookmaker_accounts integer,
  reports_enabled boolean,
  advanced_reports_enabled boolean,
  export_enabled boolean
)
language sql
security definer
set search_path = public
as $$
  select *
  from public.get_plan_for_user(auth.uid());
$$;

-- -----------------------------------------------------------------------------
-- Proteções de backend por plano
-- -----------------------------------------------------------------------------

create or replace function public.enforce_bookmaker_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_row record;
  current_count integer;
begin
  select * into plan_row from public.get_plan_for_user(new.user_id) limit 1;

  if plan_row.max_bookmakers is null then
    return new;
  end if;

  select count(*) into current_count
  from public.bookmakers
  where user_id = new.user_id;

  if current_count >= plan_row.max_bookmakers then
    raise exception 'Limite do plano atingido: máximo de % casas.', plan_row.max_bookmakers;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_bookmaker_account_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_row record;
  current_count integer;
begin
  select * into plan_row from public.get_plan_for_user(new.user_id) limit 1;

  if plan_row.max_bookmaker_accounts is null then
    return new;
  end if;

  select count(*) into current_count
  from public.bookmaker_accounts
  where user_id = new.user_id;

  if current_count >= plan_row.max_bookmaker_accounts then
    raise exception 'Limite do plano atingido: máximo de % contas de casa.', plan_row.max_bookmaker_accounts;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_operation_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_row record;
  current_count integer;
  month_start date;
  month_end date;
begin
  select * into plan_row from public.get_plan_for_user(new.user_id) limit 1;

  if plan_row.max_operations_per_month is null then
    return new;
  end if;

  month_start := date_trunc('month', new.operation_date)::date;
  month_end := (date_trunc('month', new.operation_date) + interval '1 month - 1 day')::date;

  select count(*) into current_count
  from public.operations
  where user_id = new.user_id
    and operation_date between month_start and month_end;

  if current_count >= plan_row.max_operations_per_month then
    raise exception 'Limite do plano atingido: máximo de % operações no mês.', plan_row.max_operations_per_month;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_bet_limits_stmt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  row_item record;
  plan_row record;
  total_month_bets integer;
  total_operation_bets integer;
  month_start date;
  month_end date;
begin
  for row_item in
    select distinct user_id, operation_id, bet_date
    from new_bets
  loop
    select * into plan_row from public.get_plan_for_user(row_item.user_id) limit 1;

    month_start := date_trunc('month', row_item.bet_date)::date;
    month_end := (date_trunc('month', row_item.bet_date) + interval '1 month - 1 day')::date;

    if plan_row.max_bets_per_month is not null then
      select count(*) into total_month_bets
      from public.bets
      where user_id = row_item.user_id
        and bet_date between month_start and month_end;

      if total_month_bets > plan_row.max_bets_per_month then
        raise exception 'Limite do plano atingido: máximo de % apostas no mês.', plan_row.max_bets_per_month;
      end if;
    end if;

    if plan_row.max_bets_per_operation is not null and row_item.operation_id is not null then
      select count(*) into total_operation_bets
      from public.bets
      where user_id = row_item.user_id
        and operation_id = row_item.operation_id;

      if total_operation_bets > plan_row.max_bets_per_operation then
        raise exception 'Limite do plano atingido: máximo de % apostas por operação.', plan_row.max_bets_per_operation;
      end if;
    end if;
  end loop;

  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists trg_plans_updated_at on public.plans;
create trigger trg_plans_updated_at
before update on public.plans
for each row execute function public.set_updated_at();

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
before update on public.subscriptions
for each row execute function public.set_updated_at();

drop trigger if exists trg_bookmakers_updated_at on public.bookmakers;
create trigger trg_bookmakers_updated_at
before update on public.bookmakers
for each row execute function public.set_updated_at();

drop trigger if exists trg_bookmaker_accounts_updated_at on public.bookmaker_accounts;
create trigger trg_bookmaker_accounts_updated_at
before update on public.bookmaker_accounts
for each row execute function public.set_updated_at();

drop trigger if exists trg_operations_updated_at on public.operations;
create trigger trg_operations_updated_at
before update on public.operations
for each row execute function public.set_updated_at();

drop trigger if exists trg_bets_updated_at on public.bets;
create trigger trg_bets_updated_at
before update on public.bets
for each row execute function public.set_updated_at();

drop trigger if exists trg_movements_updated_at on public.movements;
create trigger trg_movements_updated_at
before update on public.movements
for each row execute function public.set_updated_at();

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
before update on public.app_settings
for each row execute function public.set_updated_at();

drop trigger if exists trg_on_auth_user_created on auth.users;
create trigger trg_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

drop trigger if exists trg_enforce_bookmaker_limit on public.bookmakers;
create trigger trg_enforce_bookmaker_limit
before insert on public.bookmakers
for each row execute function public.enforce_bookmaker_limit();

drop trigger if exists trg_enforce_bookmaker_account_limit on public.bookmaker_accounts;
create trigger trg_enforce_bookmaker_account_limit
before insert on public.bookmaker_accounts
for each row execute function public.enforce_bookmaker_account_limit();

drop trigger if exists trg_enforce_operation_limit on public.operations;
create trigger trg_enforce_operation_limit
before insert on public.operations
for each row execute function public.enforce_operation_limit();

drop trigger if exists trg_enforce_bet_limits_insert on public.bets;
create trigger trg_enforce_bet_limits_insert
after insert on public.bets
referencing new table as new_bets
for each statement execute function public.enforce_bet_limits_stmt();

drop trigger if exists trg_enforce_bet_limits_update on public.bets;
create trigger trg_enforce_bet_limits_update
after update of user_id, operation_id, bet_date on public.bets
referencing new table as new_bets
for each statement execute function public.enforce_bet_limits_stmt();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.bookmakers enable row level security;
alter table public.bookmaker_accounts enable row level security;
alter table public.operations enable row level security;
alter table public.bets enable row level security;
alter table public.movements enable row level security;
alter table public.app_settings enable row level security;

DO $$
DECLARE r record;
BEGIN
  FOR r IN (
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles',
        'plans',
        'subscriptions',
        'bookmakers',
        'bookmaker_accounts',
        'operations',
        'bets',
        'movements',
        'app_settings'
      )
  ) LOOP
    EXECUTE format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

create policy profiles_select_own on public.profiles
for select to authenticated
using (id = auth.uid());

create policy profiles_update_own on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy plans_select_all on public.plans
for select to authenticated
using (is_active = true);

create policy subscriptions_select_own on public.subscriptions
for select to authenticated
using (user_id = auth.uid());

create policy subscriptions_insert_service on public.subscriptions
for insert to service_role
with check (true);

create policy subscriptions_update_service on public.subscriptions
for update to service_role
using (true)
with check (true);

create policy subscriptions_delete_service on public.subscriptions
for delete to service_role
using (true);

create policy bookmakers_select_own on public.bookmakers
for select to authenticated
using (user_id = auth.uid());
create policy bookmakers_insert_own on public.bookmakers
for insert to authenticated
with check (user_id = auth.uid());
create policy bookmakers_update_own on public.bookmakers
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
create policy bookmakers_delete_own on public.bookmakers
for delete to authenticated
using (user_id = auth.uid());

create policy bookmaker_accounts_select_own on public.bookmaker_accounts
for select to authenticated
using (user_id = auth.uid());
create policy bookmaker_accounts_insert_own on public.bookmaker_accounts
for insert to authenticated
with check (user_id = auth.uid());
create policy bookmaker_accounts_update_own on public.bookmaker_accounts
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
create policy bookmaker_accounts_delete_own on public.bookmaker_accounts
for delete to authenticated
using (user_id = auth.uid());

create policy operations_select_own on public.operations
for select to authenticated
using (user_id = auth.uid());
create policy operations_insert_own on public.operations
for insert to authenticated
with check (user_id = auth.uid());
create policy operations_update_own on public.operations
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
create policy operations_delete_own on public.operations
for delete to authenticated
using (user_id = auth.uid());

create policy bets_select_own on public.bets
for select to authenticated
using (user_id = auth.uid());
create policy bets_insert_own on public.bets
for insert to authenticated
with check (user_id = auth.uid());
create policy bets_update_own on public.bets
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
create policy bets_delete_own on public.bets
for delete to authenticated
using (user_id = auth.uid());

create policy movements_select_own on public.movements
for select to authenticated
using (user_id = auth.uid());
create policy movements_insert_own on public.movements
for insert to authenticated
with check (user_id = auth.uid());
create policy movements_update_own on public.movements
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
create policy movements_delete_own on public.movements
for delete to authenticated
using (user_id = auth.uid());

create policy app_settings_select_own on public.app_settings
for select to authenticated
using (user_id = auth.uid());
create policy app_settings_insert_own on public.app_settings
for insert to authenticated
with check (user_id = auth.uid());
create policy app_settings_update_own on public.app_settings
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
create policy app_settings_delete_own on public.app_settings
for delete to authenticated
using (user_id = auth.uid());

grant execute on function public.get_plan_for_user(uuid) to service_role;
grant execute on function public.get_my_active_plan() to authenticated;
