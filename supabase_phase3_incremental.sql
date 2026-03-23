-- Fase 3 - ajustes incrementais de billing / plano ativo / backend safety
-- Seguro para rodar em banco já existente.

create extension if not exists pgcrypto;

create index if not exists subscriptions_user_status_idx
  on public.subscriptions(user_id, status, current_period_ends_at desc, updated_at desc);

create index if not exists subscriptions_provider_customer_id_idx
  on public.subscriptions(provider_customer_id)
  where provider_customer_id is not null;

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
    coalesce(p.reports_enabled, fp.reports_enabled, false) as reports_enabled,
    coalesce(p.advanced_reports_enabled, fp.advanced_reports_enabled, false) as advanced_reports_enabled,
    coalesce(p.export_enabled, fp.export_enabled, false) as export_enabled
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

grant execute on function public.get_plan_for_user(uuid) to service_role;
grant execute on function public.get_my_active_plan() to authenticated;
