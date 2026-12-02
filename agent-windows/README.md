# Agente Windows Trópicos — diagnóstico e consulta somente leitura

Esta etapa contém dois comandos independentes. Nenhum deles imprime etiquetas.

## 1. Diagnóstico local (já testado)

Verifica o computador, a conexão HTTPS com o Supabase Auth e a presença da impressora
Windows `Argox OS-2140 PPLA` via `Get-Printer`. Não acessa a fila.

No PowerShell, dentro da pasta `agent-windows`:

```powershell
$env:SUPABASE_URL = "https://eoakhhfoyxiczggzigig.supabase.co"
$env:SUPABASE_ANON_KEY = "SUA_CHAVE_PUBLICA_ANON_OU_PUBLISHABLE"
$env:PRINTER_NAME = "Argox OS-2140 PPLA"
npm run dry-run
```

## 2. Consulta agregada da fila (preparada, ainda não ativada)

O comando `queue-status` chama uma Edge Function separada, `print-agent-status`,
que só devolve contagens por situação: `pending`, `printed`, `failed`,
`cancelled` e `uncertain`. Não devolve clientes, bobinas ou dados das etiquetas.

**Não execute ainda.** Primeiro é necessário configurar os secrets no Supabase e
implantar somente a função `print-agent-status`. Essa implantação ainda não foi feita.

Secrets necessários no servidor Supabase:
- `PRINT_AGENT_STATUS_TOKEN`: token privado exclusivo para a consulta de status.
- `SUPABASE_SERVICE_ROLE_KEY`: permanece somente no servidor.
- `SUPABASE_URL`: URL do projeto.

A função de status é isolada da função operacional `print-agent` e tem seu próprio
token. Ela não contém ações `claim`, `complete` ou impressão. A configuração
`supabase/config.toml` desativa a validação JWT do gateway apenas para
`print-agent-status`; o código dessa função valida o token privado antes de consultar.
A chave `service_role` nunca deve ser colocada no computador Windows.

Depois de receber a confirmação de que a função foi implantada e os secrets foram
configurados, o comando será:

```powershell
$env:SUPABASE_URL = "https://eoakhhfoyxiczggzigig.supabase.co"
$env:SUPABASE_ANON_KEY = "SUA_CHAVE_PUBLICA_ANON_OU_PUBLISHABLE"
$env:PRINT_AGENT_STATUS_TOKEN = "TOKEN_PRIVADO_DE_STATUS"
npm run queue-status
```

Não salve o token privado em arquivos, não o envie por mensagem e não o coloque no
GitHub. Use-o somente como variável de ambiente temporária no PowerShell.

## Garantias e limites

- `dry-run` continua sem consultar a fila.
- `queue-status` faz apenas consultas agregadas de leitura.
- Nenhum comando chama `claim_next_label_job`, `complete_label_job`,
  `emit_label` ou o spooler de impressão.
- A consulta não altera trabalhos, sequências ou numeração de bobinas.
- A confirmação da fila não é teste de impressão física nem autorização para ativar
  a impressão automática.
