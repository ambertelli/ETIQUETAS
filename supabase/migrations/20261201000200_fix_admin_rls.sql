-- Corrige as políticas administrativas para evitar recursão de RLS em public.profiles.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles"
  on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Authenticated users can read active recipes" on public.recipes;
create policy "Authenticated users can read active recipes"
  on public.recipes for select to authenticated
  using (active or public.is_admin());

drop policy if exists "Admins can insert recipes" on public.recipes;
create policy "Admins can insert recipes"
  on public.recipes for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update recipes" on public.recipes;
create policy "Admins can update recipes"
  on public.recipes for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete recipes" on public.recipes;
create policy "Admins can delete recipes"
  on public.recipes for delete to authenticated
  using (public.is_admin());

drop policy if exists "Admins can read monthly sequences" on public.monthly_sequences;
create policy "Admins can read monthly sequences"
  on public.monthly_sequences for select to authenticated
  using (public.is_admin());

drop policy if exists "Operators can read own jobs and admins all jobs" on public.label_print_jobs;
create policy "Operators can read own jobs and admins all jobs"
  on public.label_print_jobs for select to authenticated
  using (operator_id = auth.uid() or public.is_admin());
