-- Rastreabilidade individual e base para acesso temporário de clientes.
-- O UUID existente em label_print_jobs.id será o identificador estável da bobina.
-- Esta migration NÃO libera consulta pública e NÃO altera a fila de impressão.

create table if not exists public.bobina_access_grants (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.label_print_jobs(id) on delete restrict,
  customer_name text not null check (length(trim(customer_name)) between 1 and 160),
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint bobina_access_grants_expiry_check
    check (expires_at > created_at)
);

create index if not exists bobina_access_grants_job_idx
  on public.bobina_access_grants (job_id, created_at desc);

create index if not exists bobina_access_grants_active_expiry_idx
  on public.bobina_access_grants (expires_at)
  where revoked_at is null;

alter table public.bobina_access_grants enable row level security;

-- Nenhum acesso direto pelo navegador, nem mesmo para usuários autenticados.
-- As próximas Edge Functions validarão o usuário administrador e consultarão
-- esta tabela com service_role, retornando somente os campos autorizados.
revoke all on table public.bobina_access_grants from public, anon, authenticated;
grant all on table public.bobina_access_grants to service_role;

comment on table public.bobina_access_grants is
  'Autorizações temporárias por bobina. Armazena somente SHA-256 do token; nunca o token em texto puro.';
comment on column public.bobina_access_grants.job_id is
  'Identificador UUID estável da bobina em label_print_jobs; consulta continua protegida por autenticação.';
comment on column public.bobina_access_grants.token_hash is
  'Hash SHA-256 do token de acesso temporário; não deve ser exposto ao cliente.';
comment on column public.bobina_access_grants.expires_at is
  'Data/hora limite da autorização temporária.';
comment on column public.bobina_access_grants.revoked_at is
  'Preenchido para revogar imediatamente uma autorização ainda válida.';
