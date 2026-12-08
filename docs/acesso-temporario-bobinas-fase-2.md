# Acesso temporário por bobina — fase 2

## O que esta etapa entrega

A Edge Function `bobina-access` implementa três ações:

- `issue`: somente administrador autenticado pode criar uma autorização para uma bobina.
- `revoke`: somente administrador autenticado pode revogar uma autorização imediatamente.
- `lookup`: consulta os dados permitidos usando o token temporário, sem login.

O token é gerado com 256 bits aleatórios. O banco recebe somente o hash SHA-256 em `bobina_access_grants.token_hash`. O token bruto aparece uma única vez na resposta de emissão. Respostas usam `Cache-Control: no-store`.

A emissão exige que o cliente informado corresponda ao cliente gravado em `label_print_jobs.label_data.customer`. A validade deve estar no futuro e não pode ultrapassar 30 dias. A consulta retorna apenas os campos da etiqueta permitidos, nunca o UUID interno, o hash, o operador_id ou dados de fila/impressão.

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
- A migration `20261207000100_bobina_access_grants.sql` precisa estar aplicada no projeto Supabase correto antes do deploy da função.
- A função é configurada com `verify_jwt = false` para permitir o fluxo de token do cliente; as ações administrativas validam explicitamente o JWT com Auth e conferem o perfil `admin` no servidor. Nunca expor a chave service_role ao navegador.
