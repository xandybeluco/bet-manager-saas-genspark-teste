-- 1) Ative o provedor de e-mail/senha em Authentication > Providers > Email
-- 2) Crie sua conta pela nova tela de login do app
-- 3) Rode este script no SQL Editor do Supabase
-- 4) Volte ao dashboard e clique em "Vincular meus dados" se aparecer o aviso

create extension if not exists pgcrypto;

alter table public.bookmakers add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.bets add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.movements add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.operations add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.app_settings add column if not exists user_id uuid references auth.users(id) on delete cascade;

update public.bookmakers set user_id = null where user_id is null;
update public.bets set user_id = null where user_id is null;
update public.movements set user_id = null where user_id is null;
update public.operations set user_id = null where user_id is null;
update public.app_settings set user_id = null where user_id is null;

create unique index if not exists app_settings_user_id_unique on public.app_settings(user_id) where user_id is not null;

alter table public.bookmakers enable row level security;
alter table public.bets enable row level security;
alter table public.movements enable row level security;
alter table public.operations enable row level security;
alter table public.app_settings enable row level security;

-- limpa policies antigas
DO $$
DECLARE r record;
BEGIN
  FOR r IN (
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('bookmakers', 'bets', 'movements', 'operations', 'app_settings')
  ) LOOP
    EXECUTE format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- policies privadas por usuário, com exceção temporária para linhas antigas user_id null
create policy bookmakers_select_own on public.bookmakers for select to authenticated using (user_id = auth.uid() or user_id is null);
create policy bookmakers_insert_own on public.bookmakers for insert to authenticated with check (user_id = auth.uid());
create policy bookmakers_update_own on public.bookmakers for update to authenticated using (user_id = auth.uid() or user_id is null) with check (user_id = auth.uid());
create policy bookmakers_delete_own on public.bookmakers for delete to authenticated using (user_id = auth.uid() or user_id is null);

create policy bets_select_own on public.bets for select to authenticated using (user_id = auth.uid() or user_id is null);
create policy bets_insert_own on public.bets for insert to authenticated with check (user_id = auth.uid());
create policy bets_update_own on public.bets for update to authenticated using (user_id = auth.uid() or user_id is null) with check (user_id = auth.uid());
create policy bets_delete_own on public.bets for delete to authenticated using (user_id = auth.uid() or user_id is null);

create policy movements_select_own on public.movements for select to authenticated using (user_id = auth.uid() or user_id is null);
create policy movements_insert_own on public.movements for insert to authenticated with check (user_id = auth.uid());
create policy movements_update_own on public.movements for update to authenticated using (user_id = auth.uid() or user_id is null) with check (user_id = auth.uid());
create policy movements_delete_own on public.movements for delete to authenticated using (user_id = auth.uid() or user_id is null);

create policy operations_select_own on public.operations for select to authenticated using (user_id = auth.uid() or user_id is null);
create policy operations_insert_own on public.operations for insert to authenticated with check (user_id = auth.uid());
create policy operations_update_own on public.operations for update to authenticated using (user_id = auth.uid() or user_id is null) with check (user_id = auth.uid());
create policy operations_delete_own on public.operations for delete to authenticated using (user_id = auth.uid() or user_id is null);

create policy app_settings_select_own on public.app_settings for select to authenticated using (user_id = auth.uid() or user_id is null);
create policy app_settings_insert_own on public.app_settings for insert to authenticated with check (user_id = auth.uid());
create policy app_settings_update_own on public.app_settings for update to authenticated using (user_id = auth.uid() or user_id is null) with check (user_id = auth.uid());
create policy app_settings_delete_own on public.app_settings for delete to authenticated using (user_id = auth.uid() or user_id is null);
