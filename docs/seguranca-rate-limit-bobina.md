# Endurecimento do rate limit de consulta de bobinas

## IP de origem

- A função usa exclusivamente o cabeçalho `cf-connecting-ip`.
- Não confia em `x-real-ip`, `x-forwarded-for`, listas de IPs ou valores com porta.
- IPv4 é validado em quatro octetos decimais estritos; IPv6 é validado e canonicalizado pelo parser URL do runtime.
- Se o cabeçalho estiver ausente ou inválido, a consulta falha fechada com HTTP 503.
- A confiança no cabeçalho ainda precisa ser confirmada por teste no endpoint Supabase efetivamente publicado. Se o gateway não o fornecer de forma confiável, não habilitar consulta pública até escolher uma origem de IP comprovadamente confiável.

## Hash da chave

- A chave persistida passa a ser HMAC-SHA-256 do IP canonicalizado, com separação de domínio.
- O segredo `BOBINA_RATE_LIMIT_HMAC_SECRET` deve ser configurado como secret da Edge Function, nunca em variáveis `VITE_*`, código do navegador ou Git.
- O segredo deve ter pelo menos 32 bytes aleatórios. A função falha fechada com HTTP 503 se estiver ausente ou for curto.
- Rotacionar esse segredo reinicia as chaves de contagem existentes; planejar a rotação fora de períodos de abuso.

## Limite e retenção

- Mantém 30 tentativas por chave em uma janela de 15 minutos.
- A migration `20261211000100_bobina_access_rate_limit_retention.sql` instala uma função de limpeza e agenda `pg_cron` para executá-la de hora em hora.
- Registros sem atividade há mais de 24 horas são removidos.
- A migration anterior de rate limit deve estar aplicada antes desta migration.

## Validação antes da ativação

1. Aplicar migrations na ordem correta somente após autorização.
2. Configurar `BOBINA_RATE_LIMIT_HMAC_SECRET` no Supabase Secrets, usando gerador criptograficamente seguro (mínimo 32 bytes).
3. Publicar a Edge Function somente após autorização.
4. Fazer requisição de diagnóstico ao endpoint real e confirmar que `cf-connecting-ip` chega corretamente e não pode ser definido pelo cliente.
5. Confirmar execução do job em `cron.job` e histórico em `cron.job_run_details`.
6. Testar IPv4, IPv6, cabeçalho ausente/inválido, 30 tentativas, bloqueio da 31ª e limpeza de registros antigos.

Esta PR altera somente o código e adiciona uma migration. Não aplica migrations, não configura secrets, não publica a Edge Function e não habilita a consulta em produção.
