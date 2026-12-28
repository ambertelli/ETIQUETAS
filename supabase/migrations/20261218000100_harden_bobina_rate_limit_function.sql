-- Endurece a função SECURITY DEFINER usada pelo rate limit.
-- Migration aditiva: corrige instalações que já aplicaram a migration inicial.
create or replace function public.consume_bobina_access_rate_limit(
  p_key_hash text,
  p_now timestamptz,
  p_window_seconds integer,
  p_max_attempts integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts integer;
begin
  if p_key_hash is null
     or p_key_hash !~ '^[0-9a-f]{64}$'
     or p_now is null
     or p_window_seconds is null
     or p_window_seconds < 1
     or p_max_attempts is null
     or p_max_attempts < 1 then
    raise exception 'Parâmetros de limite inválidos';
  end if;

  insert into public.bobina_access_rate_limits (key_hash, window_started_at, attempts, updated_at)
  values (p_key_hash, p_now, 1, p_now)
  on conflict (key_hash) do update
    set window_started_at = case
          when bobina_access_rate_limits.window_started_at <= p_now - pg_catalog.make_interval(secs => p_window_seconds)
            then p_now
          else bobina_access_rate_limits.window_started_at
        end,
        attempts = case
          when bobina_access_rate_limits.window_started_at <= p_now - pg_catalog.make_interval(secs => p_window_seconds)
            then 1
          else bobina_access_rate_limits.attempts + 1
        end,
        updated_at = p_now
  returning attempts into v_attempts;

  return v_attempts <= p_max_attempts;
end;
$$;

revoke all on function public.consume_bobina_access_rate_limit(text, timestamptz, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_bobina_access_rate_limit(text, timestamptz, integer, integer)
  to service_role;

comment on function public.consume_bobina_access_rate_limit(text, timestamptz, integer, integer) is
  'Consome uma tentativa do rate limit por chave HMAC; SECURITY DEFINER com search_path vazio e objetos qualificados.';
