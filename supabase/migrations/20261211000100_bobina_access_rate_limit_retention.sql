-- Retenção dos contadores do rate limit: remove chaves sem atividade há 24 horas.
-- O job roda de hora em hora; a janela ativa de 15 minutos permanece intacta.
create extension if not exists pg_cron with schema pg_catalog;

-- Privilégios recomendados pelo Supabase para administrar os jobs do Cron.
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create or replace function public.cleanup_bobina_access_rate_limits()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted bigint;
begin
  delete from public.bobina_access_rate_limits
  where updated_at < pg_catalog.now() - interval '24 hours';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.cleanup_bobina_access_rate_limits() from public, anon, authenticated;

-- Mantém um único agendamento com nome estável ao reaplicar a migration.
select cron.unschedule(jobid)
from cron.job
where jobname = 'bobina-access-rate-limit-cleanup';

select cron.schedule(
  'bobina-access-rate-limit-cleanup',
  '0 * * * *',
  'select public.cleanup_bobina_access_rate_limits();'
);

comment on function public.cleanup_bobina_access_rate_limits() is
  'Remove contadores de rate limit sem atividade há mais de 24 horas; executado de hora em hora pelo pg_cron.';

comment on table public.bobina_access_rate_limits is
  'Contadores de rate limit por chave HMAC-SHA-256 do IP canonicalizado; o IP bruto não é armazenado.';
