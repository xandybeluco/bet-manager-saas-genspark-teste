-- =============================================================================
-- FIX: Sincronização de plano após pagamento Stripe
-- Aplicar via Supabase SQL Editor (Dashboard > SQL Editor > New Query)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Garante que a tabela subscriptions tem updated_at com trigger de update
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

-- Trigger de updated_at para subscriptions (idempotente)
do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'subscriptions_set_updated_at'
    and tgrelid = 'public.subscriptions'::regclass
  ) then
    create trigger subscriptions_set_updated_at
      before update on public.subscriptions
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Adiciona coluna updated_at em subscriptions (caso não exista)
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
    and table_name = 'subscriptions'
    and column_name = 'updated_at'
  ) then
    alter table public.subscriptions add column updated_at timestamptz not null default now();
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Recria get_plan_for_user com campo multi_launch derivado do plan_code
-- -----------------------------------------------------------------------------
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
  export_enabled boolean,
  multi_launch boolean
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
    coalesce(p.export_enabled, fp.export_enabled) as export_enabled,
    -- multi_launch: true para planos pro (sem limite de apostas por operação)
    (coalesce(p.max_bets_per_operation, fp.max_bets_per_operation) is null
     or coalesce(p.code, fp.code) = 'pro') as multi_launch
  from free_plan fp
  left join active_sub s on true
  left join public.plans p on p.id = s.plan_id;
$$;

-- -----------------------------------------------------------------------------
-- 4. Recria get_my_active_plan para chamar a versão atualizada
-- -----------------------------------------------------------------------------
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
  export_enabled boolean,
  multi_launch boolean
)
language sql
security definer
set search_path = public
as $$
  select *
  from public.get_plan_for_user(auth.uid());
$$;

-- Garante permissão para usuários autenticados
grant execute on function public.get_my_active_plan() to authenticated;
grant execute on function public.get_plan_for_user(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Verifica/cria índice para busca por provider_customer_id em subscriptions
-- -----------------------------------------------------------------------------
create index if not exists subscriptions_provider_customer_id_idx
  on public.subscriptions(provider_customer_id);

create index if not exists subscriptions_user_id_status_idx
  on public.subscriptions(user_id, status);

-- -----------------------------------------------------------------------------
-- 6. Diagnóstico: lista subscriptions para verificar se existem registros pro
-- (Execute separadamente para checar o estado atual)
-- -----------------------------------------------------------------------------
-- select
--   s.user_id,
--   p.code as plan_code,
--   p.name as plan_name,
--   s.status,
--   s.provider_subscription_id,
--   s.current_period_ends_at,
--   s.updated_at
-- from public.subscriptions s
-- join public.plans p on p.id = s.plan_id
-- order by s.updated_at desc
-- limit 20;

-- =============================================================================
-- FIM DO SCRIPT DE CORREÇÃO
-- =============================================================================
