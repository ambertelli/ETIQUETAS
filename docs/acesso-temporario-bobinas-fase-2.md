# Acesso temporário por bobina — fase 2

## O que esta etapa entrega

A Edge Function `bobina-access` implementa três ações:

- `issue`: somente administrador autenticado pode criar uma autorização para uma bobina.
- `revoke`: somente administrador autenticado pode revogar uma autorização imediatamente.
- `lookup`: consulta os dados permitidos usando o token temporário, sem login.

O token é gerado com 256 bits aleatórios. O banco recebe somente o hash SHA-256 em `bobina_access_grants.token_hash`. O token bruto aparece uma única vez na resposta de emissão. Respostas usam `Cache-Control: no-store`.

A emissão exige que o cliente informado corresponda ao cliente gravado em `label_print_jobs.label_data.customer` e que `label_print_jobs.print_status` seja `printed`. Bobinas pendentes, com falha, canceladas ou em estado incerto não podem receber acesso. A validade deve estar no futuro e não pode ultrapassar 30 dias. A consulta retorna somente os campos autorizados da etiqueta; o campo `operator`, identificadores internos, hashes e dados da fila/impressão não são expostos. Consultas são limitadas a 30 tentativas por IP a cada 15 minutos; somente o hash SHA-256 do IP é armazenado na tabela de controle.

## Chamadas

Todas as chamadas são POST para:

```
/functions/v1/bobina-access
```

Para `issue` e `revoke`, enviar também `Authorization: Bearer <JWT da sessão do administrador>`.

### Emitir autorização

```json
{
  "action": "issue",
  "job_id": "UUID-DA-BOBINA",
  "customer_name": "CLIENTE REGISTRADO",
  "expires_at": "2026-12-15T18:00:00.000Z"
}
```

A resposta contém `grant_id`, `token` e `expires_at`. Guardar o token imediatamente; ele não pode ser recuperado do banco.

### Consultar bobina

```json
{
  "action": "lookup",
  "token": "TOKEN_RECEBIDO_NA_EMISSAO"
}
```

A consulta retorna 404 para token inválido, expirado ou revogado.

### Revogar

```json
{
  "action": "revoke",
  "grant_id": "UUID-DA-AUTORIZACAO"
}
```

## Limites desta entrega

- Não aplica migrations nem faz deploy no Supabase.
- Não cria ainda a tela administrativa, a página visual aberta pelo QR Code, nem a integração do token com o QR impresso.
- Não altera `emit_label`, numeração mensal, fila ou agente de impressão.
- As migrations `20261207000100_bobina_access_grants.sql` e `20261208000100_bobina_access_rate_limit.sql` precisam estar aplicadas no projeto Supabase correto antes do deploy da função.
- A função é configurada com `verify_jwt = false` para permitir o fluxo de token do cliente; as ações administrativas validam explicitamente o JWT com Auth e conferem o perfil `admin` no servidor. Nunca expor a chave service_role ao navegador.
