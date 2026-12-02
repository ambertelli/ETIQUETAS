# Agente Windows Trópicos — etapa inicial (dry-run)

Esta versão faz somente diagnóstico local. **Não imprime, não acessa a fila de trabalhos e não altera o Supabase.**

## O que verifica

- Nome do computador e versão do Windows.
- Conectividade HTTPS com o endpoint público de saúde do Supabase Auth, enviando a chave pública anon/publishable no cabeçalho `apikey`.
- Presença da impressora Windows `Argox OS-2140 PPLA`, lendo nome, driver, porta, compartilhamento e status via `Get-Printer`.

## O que NÃO faz

- Não chama a Edge Function `print-agent`.
- Não chama as RPCs `claim_next_label_job` ou `complete_label_job`.
- Não chama `emit_label`.
- Não reivindica, atualiza ou conclui trabalhos.
- Não envia comandos ao spooler para imprimir.
- Não usa `service_role`, secret key, senha ou token do agente. A chave anon/publishable é a chave pública destinada a chamadas do cliente.

## Requisitos

- Windows 10/11.
- Node.js 20 ou superior.
- A impressora deve estar instalada no Windows para que a consulta local possa encontrá-la.
- A chave pública anon/publishable do projeto Supabase, disponível em Project Settings → API Keys (ou na seção API do projeto, conforme a interface).

## Executar no computador Conversao

Abra PowerShell na pasta `agent-windows`. Configure as variáveis na sessão atual:

```powershell
$env:SUPABASE_URL = "https://eoakhhfoyxiczggzigig.supabase.co"
$env:SUPABASE_ANON_KEY = "COLE_AQUI_A_CHAVE_PUBLICA_ANON_OU_PUBLISHABLE"
$env:PRINTER_NAME = "Argox OS-2140 PPLA"
npm run dry-run
```

Use somente a chave pública anon/publishable. **Nunca** use `service_role`, `secret key`, senha ou token privado. Não publique a chave em logs, capturas de tela ou no repositório. O script usa apenas variáveis de ambiente desta sessão; o arquivo `.env.example` serve como referência e não é carregado automaticamente.

## Resultado esperado

O relatório mostra o nome do computador, o status HTTP do endpoint de saúde do Supabase e os dados da impressora encontrada pelo Windows. Com a chave pública válida, espera-se HTTP 200. Se algum teste falhar, o programa informa qual item precisa ser verificado.

## Próxima etapa (ainda não incluída)

Após validar este diagnóstico, será necessário preparar uma verificação autenticada e estritamente somente leitura no servidor antes de qualquer operação de fila. O uso de `claim` altera a fila e cria uma tentativa, portanto não será usado em modo dry-run. A ativação de reivindicação, conclusão de trabalhos e impressão física exigirá etapas próprias de revisão e autorização.
