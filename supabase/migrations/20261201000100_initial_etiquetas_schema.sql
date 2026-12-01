-- Etiquetas Industriais Trópicos
-- Schema inicial: receitas compartilhadas, sequência mensal atômica e histórico de emissão.
-- Execute no SQL Editor do projeto Supabase exclusivo de Etiquetas.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'operator' check (role in ('admin', 'operator')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    'operator'
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  label_data jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists recipes_name_lower_uidx
  on public.recipes (lower(name));

create table if not exists public.monthly_sequences (
  sequence_year integer not null check (sequence_year between 2020 and 2200),
  sequence_month integer not null check (sequence_month between 1 and 12),
  start_number bigint not null check (start_number >= 0),
  next_number bigint not null check (next_number >= start_number),
  configured_by uuid references auth.users(id),
  configured_at timestamptz not null default now(),
  primary key (sequence_year, sequence_month)
);

create table if not exists public.label_print_jobs (
  id uuid primary key default gen_random_uuid(),
  sequence_year integer not null,
  sequence_month integer not null,
  bobina_number bigint not null,
  recipe_id uuid references public.recipes(id) on delete set null,
  recipe_name text,
  label_data jsonb not null,
  operator_id uuid not null references auth.users(id),
  print_status text not null default 'pending'
    check (print_status in ('pending', 'printed', 'failed', 'cancelled')),
  created_at timestamptz not null default now(),
  printed_at timestamptz,
  constraint label_print_jobs_sequence_fk
    foreign key (sequence_year, sequence_month)
    references public.monthly_sequences(sequence_year, sequence_month),
  constraint label_print_jobs_unique_number
    unique (sequence_year, sequence_month, bobina_number)
);

create index if not exists label_print_jobs_created_at_idx
  on public.label_print_jobs (created_at desc);

alter table public.profiles enable row level security;
alter table public.recipes enable row level security;
alter table public.monthly_sequences enable row level security;
alter table public.label_print_jobs enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles"
  on public.profiles for update to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ))
  with check (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ));

drop policy if exists "Authenticated users can read active recipes" on public.recipes;
create policy "Authenticated users can read active recipes"
  on public.recipes for select to authenticated
  using (active or exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ));

drop policy if exists "Admins can insert recipes" on public.recipes;
create policy "Admins can insert recipes"
  on public.recipes for insert to authenticated
  with check (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ));

drop policy if exists "Admins can update recipes" on public.recipes;
create policy "Admins can update recipes"
  on public.recipes for update to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ))
  with check (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ));

drop policy if exists "Admins can delete recipes" on public.recipes;
create policy "Admins can delete recipes"
  on public.recipes for delete to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ));

drop policy if exists "Admins can read monthly sequences" on public.monthly_sequences;
create policy "Admins can read monthly sequences"
  on public.monthly_sequences for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'admin'
  ));

drop policy if exists "Operators can read own jobs and admins all jobs" on public.label_print_jobs;
create policy "Operators can read own jobs and admins all jobs"
  on public.label_print_jobs for select to authenticated
  using (
    operator_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid()) and p.role = 'admin'
    )
  );

create or replace function public.configure_monthly_sequence(
  p_year integer,
  p_month integer,
  p_start_number bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles
    where user_id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Apenas administradores podem configurar a sequência.';
  end if;

  if p_year < 2020 or p_year > 2200 or p_month < 1 or p_month > 12 or p_start_number < 0 then
    raise exception 'Ano, mês ou número inicial inválido.';
  end if;

  if exists (
    select 1 from public.label_print_jobs
    where sequence_year = p_year and sequence_month = p_month
  ) then
    raise exception 'Já existem etiquetas emitidas neste mês; a sequência não pode ser reiniciada.';
  end if;

  insert into public.monthly_sequences (
    sequence_year, sequence_month, start_number, next_number, configured_by, configured_at
  ) values (
    p_year, p_month, p_start_number, p_start_number, auth.uid(), now()
  )
  on conflict (sequence_year, sequence_month) do update
    set start_number = excluded.start_number,
        next_number = excluded.next_number,
        configured_by = excluded.configured_by,
        configured_at = now();
end;
$$;

create or replace function public.emit_label(
  p_recipe_id uuid,
  p_label_data jsonb
)
returns table (
  job_id uuid,
  sequence_year integer,
  sequence_month integer,
  bobina_number bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer := extract(year from now() at time zone 'America/Sao_Paulo')::integer;
  v_month integer := extract(month from now() at time zone 'America/Sao_Paulo')::integer;
  v_number bigint;
  v_job_id uuid;
  v_recipe_name text;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles
    where user_id = auth.uid() and role in ('admin', 'operator')
  ) then
    raise exception 'Usuário não autorizado.';
  end if;

  if p_label_data is null or jsonb_typeof(p_label_data) <> 'object' then
    raise exception 'Dados da etiqueta inválidos.';
  end if;

  if p_recipe_id is not null then
    select name into v_recipe_name
    from public.recipes
    where id = p_recipe_id and active = true;
    if v_recipe_name is null then
      raise exception 'Receita não encontrada ou inativa.';
    end if;
  end if;

  update public.monthly_sequences
     set next_number = next_number + 1
   where monthly_sequences.sequence_year = v_year
     and monthly_sequences.sequence_month = v_month
   returning next_number - 1 into v_number;

  if v_number is null then
    raise exception 'A sequência deste mês ainda não foi configurada pelo administrador.';
  end if;

  insert into public.label_print_jobs (
    sequence_year, sequence_month, bobina_number,
    recipe_id, recipe_name, label_data, operator_id
  ) values (
    v_year, v_month, v_number,
    p_recipe_id, v_recipe_name, p_label_data, auth.uid()
  )
  returning id into v_job_id;

  return query select v_job_id, v_year, v_month, v_number;
end;
$$;

revoke all on function public.configure_monthly_sequence(integer, integer, bigint) from public;
revoke all on function public.emit_label(uuid, jsonb) from public;
grant execute on function public.configure_monthly_sequence(integer, integer, bigint) to authenticated;
grant execute on function public.emit_label(uuid, jsonb) to authenticated;

grant select on public.profiles, public.recipes, public.monthly_sequences, public.label_print_jobs to authenticated;
grant insert, update, delete on public.recipes to authenticated;
grant update on public.profiles to authenticated;

-- Após criar o primeiro usuário em Authentication > Users, promova-o a administrador:
-- update public.profiles
-- set role = 'admin'
-- where user_id = (select id from auth.users where email = 'SEU_EMAIL');
