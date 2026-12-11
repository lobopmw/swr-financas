-- ============================================================
-- SWR Finanças — Tabela de Sincronização na Nuvem (Supabase)
-- Reaproveita public.profiles e public.is_admin() do SWR Compras
-- ============================================================

create table if not exists public.finance_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.finance_backups enable row level security;

drop policy if exists "Usuario aprovado gerencia proprias financas" on public.finance_backups;
create policy "Usuario aprovado gerencia proprias financas"
  on public.finance_backups
  for all
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_active = true
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_active = true
    )
  );

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.finance_backups to authenticated;

-- Função segura (SECURITY DEFINER) para Admin excluir usuários completamente
create or replace function public.admin_delete_user(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas administradores podem excluir usuários.';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'Você não pode excluir a sua própria conta.';
  end if;

  delete from auth.users where id = target_user_id;
end;
$$;

grant execute on function public.admin_delete_user(uuid) to authenticated;
