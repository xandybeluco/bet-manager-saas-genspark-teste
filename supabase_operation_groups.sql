create table if not exists public.operations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  operation_date date not null default current_date,
  event_name text not null,
  sport text,
  notes text
);

alter table public.bets
  add column if not exists operation_id uuid references public.operations(id) on delete cascade;

alter table public.operations enable row level security;
drop policy if exists "operations_select" on public.operations;
drop policy if exists "operations_insert" on public.operations;
drop policy if exists "operations_update" on public.operations;
drop policy if exists "operations_delete" on public.operations;

create policy "operations_select"
on public.operations
for select
to anon
using (true);

create policy "operations_insert"
on public.operations
for insert
to anon
with check (true);

create policy "operations_update"
on public.operations
for update
to anon
using (true)
with check (true);

create policy "operations_delete"
on public.operations
for delete
to anon
using (true);
