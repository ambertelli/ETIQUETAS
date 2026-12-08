-- Limitação persistente de tentativas para consulta temporária de bobinas.
-- A chave é um SHA-256 do IP observado no gateway; o endereço IP bruto não é armazenado.
create table if not exists public.bobina_access_rate_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  attempts integer not null check (attempts > 0),
  updated_at timestamptz not null default now()
);

alter table public.bobina_access_rate_limits enable row level security;
revoke all on table public.bobina_access_rate_limits from public, anon, authenticated;
grant all on table public.bobina_access_rate_limits to service_role;

create or replace function public.consume_bobina_access_rate_limit(
  p_key_hash text,
  p_now timestamptz,
  p_window_seconds integer,
  p_max_attempts integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempts integer;
begin
  if p_key_hash !~ '^[0-9a-f]{64}$'
     or p_window_seconds < 1
     or p_max_attempts < 1 then
    raise exception 'Parâmetros de limite inválidos';
  end if;

  insert into public.bobina_access_rate_limits (key_hash, window_started_at, attempts, updated_at)
  values (p_key_hash, p_now, 1, p_now)
  on conflict (key_hash) do update
    set window_started_at = case
          when bobina_access_rate_limits.window_started_at <= p_now - make_interval(secs => p_window_seconds)
            then p_now
          else bobina_access_rate_limits.window_started_at
        end,
        attempts = case
          when bobina_access_rate_limits.window_started_at <= p_now - make_interval(secs => p_window_seconds)
            then 1
          else bobina_access_rate_limits.attempts + 1
        end,
        updated_at = p_now
  returning attempts into v_attempts;

  return v_attempts <= p_max_attempts;
end;
$$;

revoke all on function public.consume_bobina_access_rate_limit(text, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_bobina_access_rate_limit(text, timestamptz, integer, integer) to service_role;

comment on table public.bobina_access_rate_limits is
  'Contadores temporários de tentativas por IP em hash SHA-256; não armazena IP bruto.';
