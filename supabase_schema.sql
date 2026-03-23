create extension if not exists pgcrypto;

create table if not exists public.bookmakers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  balance numeric(12,2) not null default 0,
  color text,
  created_at timestamptz not null default now()
);

create table if not exists public.operations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  operation_date date not null default current_date,
  event_name text not null,
  sport text,
  notes text
);

create table if not exists public.bets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  operation_id uuid references public.operations(id) on delete cascade,
  bet_date date not null default current_date,
  bookmaker_id uuid references public.bookmakers(id) on delete set null,
  bookmaker_name text,
  event_name text not null,
  sport text,
  market text,
  operation_type text not null default 'simple_bet',
  stake numeric(12,2) not null default 0,
  odds numeric(10,2) not null default 1,
  boosted_percentage numeric(10,2) not null default 0,
  boosted_odds numeric(10,2) not null default 1,
  exchange_commission numeric(10,2) not null default 4.5,
  is_exchange boolean not null default false,
  result text not null default 'pending',
  gross_return numeric(12,2) not null default 0,
  net_profit numeric(12,2) not null default 0,
  notes text
);

alter table public.bets add column if not exists operation_id uuid references public.operations(id) on delete cascade;

create table if not exists public.movements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  movement_date date not null default current_date,
  bookmaker_id uuid references public.bookmakers(id) on delete set null,
  bookmaker_name text,
  type text not null,
  amount numeric(12,2) not null default 0,
  notes text
);

create table if not exists public.app_settings (
  id int primary key,
  exchange_commission numeric(10,2) not null default 4.5,
  default_boost_25 numeric(10,2) not null default 25,
  default_boost_30 numeric(10,2) not null default 30,
  default_boost_50 numeric(10,2) not null default 50,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, exchange_commission, default_boost_25, default_boost_30, default_boost_50)
values (1, 4.5, 25, 30, 50)
on conflict (id) do update set
  exchange_commission = excluded.exchange_commission,
  default_boost_25 = excluded.default_boost_25,
  default_boost_30 = excluded.default_boost_30,
  default_boost_50 = excluded.default_boost_50,
  updated_at = now();
