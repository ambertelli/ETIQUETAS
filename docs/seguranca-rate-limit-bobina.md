# Endurecimento do rate limit de consulta de bobinas

## IP de origem

- A função usa exclusivamente o cabeçalho `cf-connecting-ip`.
- Não confia em `x-real-ip`, `x-forwarded-for`, listas de IPs ou valores com porta.
- IPv4 é validado em quatro octetos decimais estritos; IPv6 é validado e canonicalizado pelo parser URL do runtime.
- Se o cabeçalho estiver ausente ou inválido, a consulta falha fechada com HTTP 503.
- A confiança no cabeçalho ainda precisa ser confirmada por teste no endpoint Supabase efetivamente publicado. Se o gateway não o fornecer de forma confiável, não habilitar consulta pública até escolher uma origem de IP comprovadamente confiável.

## Hash da chave

- A chave persistida é HMAC-SHA-256 do IP canonicalizado, com separação de domínio. O comentário histórico da migration inicial descrevia SHA-256 simples; a migration de retenção atualiza o comentário da tabela para refletir o HMAC efetivamente usado.
- O segredo `BOBINA_RATE_LIMIT_HMAC_SECRET` deve ser configurado como secret da Edge Function, nunca em variáveis `VITE_*`, código do navegador ou Git.
- O segredo deve ter pelo menos 32 bytes aleatórios. A função falha fechada com HTTP 503 se estiver ausente ou for curto.
- Rotacionar esse segredo reinicia as chaves de contagem existentes; planejar a rotação fora de períodos de abuso.

## Limite e retenção

- Mantém 30 tentativas por chave em uma janela de 15 minutos.
- Registros sem atividade há mais de 24 horas são removidos por função agendada de hora em hora via pg_cron.
- A função de limpeza usa `SECURITY DEFINER` com `search_path` vazio e objetos qualificados; execução direta é revogada de `public`, `anon` e `authenticated`.
- A função de consumo do rate limit também é endurecida por migration aditiva: `SECURITY DEFINER`, `search_path` vazio, validação do hash e execução restrita a `service_role`.

## Ordem das migrations

Aplicar somente após autorização e nesta ordem:

1. `20261208000100_bobina_access_rate_limit.sql` — cria a tabela e a função inicial de rate limit.
2. `20261211000100_bobina_access_rate_limit_retention.sql` — instala a retenção de 24 horas e o agendamento pg_cron.
3. `20261218000100_harden_bobina_rate_limit_function.sql` — redefine a função de consumo com `search_path` vazio e privilégios restritos; é aditiva para bancos que já aplicaram a migration inicial.

A migration de endurecimento deve permanecer na sequência, inclusive em projetos nos quais a função inicial já exista.

## Configuração necessária antes de ativar

1. Configurar `BOBINA_RATE_LIMIT_HMAC_SECRET` no Supabase Secrets, usando gerador criptograficamente seguro (mínimo 32 bytes).
2. Publicar a Edge Function somente após autorização.
3. Fazer requisição de diagnóstico ao endpoint real e confirmar que `cf-connecting-ip` chega corretamente e não pode ser definido pelo cliente.
4. Confirmar disponibilidade e schema da extensão pg_cron antes de aplicar a migration de retenção.
5. Confirmar execução do job em `cron.job` e histórico em `cron.job_run_details`.
6. Testar IPv4, IPv6, cabeçalho ausente/inválido, 30 tentativas, bloqueio da 31ª e limpeza de registros antigos.

Esta PR altera somente o código e adiciona migrations. Não aplica migrations, não configura secrets, não publica a Edge Function e não habilita a consulta em produção.

## Diagnóstico somente leitura no Supabase

Após aplicar as migrations em ambiente autorizado, estas consultas ajudam a confirmar a instalação sem alterar dados. Execute cada bloco separadamente no SQL Editor.

```sql
-- 1. Extensão e schema do pg_cron
select e.extname, n.nspname as extension_schema
from pg_extension e
join pg_namespace n on n.oid = e.extnamespace
where e.extname = 'pg_cron';

select nspname
from pg_namespace
where nspname = 'cron';

-- 2. Agendamento esperado (deve existir uma linha ativa)
select jobid, jobname, schedule, active, username, command
from cron.job
where jobname = 'bobina-access-rate-limit-cleanup';

-- 3. Histórico recente do job
select runid, status, return_message, start_time, end_time
from cron.job_run_details
where jobid in (
  select jobid from cron.job
  where jobname = 'bobina-access-rate-limit-cleanup'
)
order by start_time desc
limit 10;

-- 4. Proprietário e modo de segurança da função de limpeza
select
  p.oid::regprocedure as function_name,
  pg_get_userbyid(p.proowner) as function_owner,
  p.prosecdef as security_definer,
  has_function_privilege('postgres', p.oid, 'EXECUTE') as postgres_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'cleanup_bobina_access_rate_limits';

-- 5. Quantidade de registros vencidos que a próxima limpeza deve remover
select count(*) as stale_rows
from public.bobina_access_rate_limits
where updated_at < now() - interval '24 hours';
```

Resultado esperado: extensão/schema presentes; exatamente um job ativo com agenda `0 * * * *`; histórico recente com status `succeeded`; função pertencente ao papel administrativo esperado e com `security_definer = true`; execução negada a `anon` e `authenticated`. O resultado de `stale_rows` pode ser zero.

Se as consultas de `cron.job` ou `cron.job_run_details` falharem porque o schema/tabela não existe, interrompa a validação: não tente criar ou corrigir objetos manualmente. Confirme primeiro a disponibilidade e o estado da extensão no projeto.

Essas consultas são somente leitura. Elas não aplicam migrations, não executam a limpeza manualmente e não alteram permissões.
