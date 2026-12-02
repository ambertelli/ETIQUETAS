-- Fila segura para o agente local de impressão.
-- Migration aditiva: preserva receitas, sequências e trabalhos existentes.
-- Aplicar somente após revisão e confirmação do projeto Supabase correto.

alter table public.label_print_jobs
  add column if not exists agent_lease_token uuid,
  add column if not exists lease_expires_at timestamptz,
  add column if not exists last_agent_id text,
  add column if not exists last_error text;

alter table public.label_print_jobs
  drop constraint if exists label_print_jobs_print_status_check;

alter table public.label_print_jobs
  add constraint label_print_jobs_print_status_check
  check (print_status in ('pending', 'printed', 'failed', 'cancelled', 'uncertain'));

create index if not exists label_print_jobs_agent_queue_idx
  on public.label_print_jobs (created_at)
  where print_status = 'pending' and agent_lease_token is null;

create table if not exists public.label_print_attempts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.label_print_jobs(id) on delete restrict,
  attempt_number integer not null check (attempt_number > 0),
  attempt_kind text not null default 'initial' check (attempt_kind in ('initial', 'reprint')),
  status text not null default 'claimed'
    check (status in ('claimed', 'printed', 'failed', 'uncertain')),
  lease_token uuid not null unique,
  agent_id text not null,
  requested_by uuid references auth.users(id),
  reason text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  unique (job_id, attempt_number)
);

create index if not exists label_print_attempts_job_idx
  on public.label_print_attempts (job_id, attempt_number desc);

alter table public.label_print_attempts enable row level security;

drop policy if exists "Admins can read print attempts" on public.label_print_attempts;
create policy "Admins can read print attempts"
  on public.label_print_attempts for select to authenticated
  using (public.is_admin());

drop policy if exists "Operators can read own print attempts" on public.label_print_attempts;
create policy "Operators can read own print attempts"
  on public.label_print_attempts for select to authenticated
  using (exists (
    select 1 from public.label_print_jobs j
    where j.id = label_print_attempts.job_id
      and j.operator_id = auth.uid()
  ));

-- Um trabalho com lease expirado vira "uncertain", nunca volta automaticamente
-- para a fila: o spooler pode ter aceitado a etiqueta antes de perder conexão.
create or replace function public.claim_next_label_job(
  p_agent_id text,
  p_lease_seconds integer default 90
)
returns table (
  job_id uuid,
  attempt_id uuid,
  lease_token uuid,
  bobina_number bigint,
  recipe_name text,
  label_data jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.label_print_jobs%rowtype;
  v_token uuid;
  v_attempt_id uuid;
  v_attempt_number integer;
begin
  if p_agent_id is null or length(trim(p_agent_id)) < 1 or length(p_agent_id) > 100 then
    raise exception 'Identificação do agente inválida.';
  end if;
  if p_lease_seconds is null or p_lease_seconds < 30 or p_lease_seconds > 300 then
    raise exception 'Prazo de lease inválido.';
  end if;

  -- Qualquer trabalho cujo agente perdeu o lease exige conferência manual.
  update public.label_print_attempts a
     set status = 'uncertain',
         finished_at = now(),
         error_message = coalesce(a.error_message, 'Lease expirou; resultado exige conferência manual.')
    from public.label_print_jobs j
   where j.agent_lease_token = a.lease_token
     and j.print_status = 'pending'
     and j.lease_expires_at < now()
     and a.status = 'claimed';

  update public.label_print_jobs
     set print_status = 'uncertain',
         last_error = 'Lease expirou; resultado exige conferência manual.',
         agent_lease_token = null,
         lease_expires_at = null
   where print_status = 'pending'
     and agent_lease_token is not null
     and lease_expires_at < now();

  select j.* into v_job
    from public.label_print_jobs j
   where j.print_status = 'pending'
     and j.agent_lease_token is null
   order by j.created_at, j.id
   for update skip locked
   limit 1;

  if not found then
    return;
  end if;

  v_token := gen_random_uuid();
  select coalesce(max(a.attempt_number), 0) + 1
    into v_attempt_number
    from public.label_print_attempts a
   where a.job_id = v_job.id;

  update public.label_print_jobs
     set agent_lease_token = v_token,
         lease_expires_at = now() + make_interval(secs => p_lease_seconds),
         last_agent_id = p_agent_id
   where id = v_job.id;

  insert into public.label_print_attempts (
    job_id, attempt_number, attempt_kind, status, lease_token, agent_id, requested_by
  ) values (
    v_job.id, v_attempt_number, 'initial', 'claimed', v_token, p_agent_id, v_job.operator_id
  ) returning id into v_attempt_id;

  return query
    select v_job.id, v_attempt_id, v_token, v_job.bobina_number, v_job.recipe_name, v_job.label_data;
end;
$$;

create or replace function public.complete_label_job(
  p_job_id uuid,
  p_lease_token uuid,
  p_result text,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt_id uuid;
  v_status text;
begin
  if p_result is null or p_result not in ('printed', 'failed', 'uncertain') then
    raise exception 'Resultado de impressão inválido.';
  end if;

  select a.id into v_attempt_id
    from public.label_print_attempts a
    join public.label_print_jobs j on j.id = a.job_id
   where a.job_id = p_job_id
     and a.lease_token = p_lease_token
     and a.status = 'claimed'
     and j.agent_lease_token = p_lease_token
     and j.print_status = 'pending'
     and j.lease_expires_at > clock_timestamp()
   for update of a, j;

  if v_attempt_id is null then
    raise exception 'Lease não encontrado, expirado ou já concluído.';
  end if;

  v_status := p_result;

  update public.label_print_attempts
     set status = v_status,
         finished_at = now(),
         error_message = nullif(left(coalesce(p_error, ''), 2000), '')
   where id = v_attempt_id;

  update public.label_print_jobs
     set print_status = v_status,
         printed_at = case when v_status = 'printed' then now() else null end,
         last_error = nullif(left(coalesce(p_error, ''), 2000), ''),
         agent_lease_token = null,
         lease_expires_at = null
   where id = p_job_id;
end;
$$;

revoke all on function public.claim_next_label_job(text, integer) from public, anon, authenticated;
revoke all on function public.complete_label_job(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_next_label_job(text, integer) to service_role;
grant execute on function public.complete_label_job(uuid, uuid, text, text) to service_role;

grant select on public.label_print_attempts to authenticated;

comment on table public.label_print_attempts is
  'Auditoria de tentativas do agente de impressão; não altera a numeração original.';
comment on column public.label_print_jobs.agent_lease_token is
  'Lease temporário exclusivo; expiração resulta em uncertain e exige conferência manual.';
