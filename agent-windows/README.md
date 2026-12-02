# Agente Windows Trópicos — etapa inicial (dry-run)

Esta versão faz somente diagnóstico local. **Não imprime, não acessa a fila de trabalhos e não altera o Supabase.**

## O que verifica

- Nome do computador e versão do Windows.
- Conectividade HTTPS com o endpoint público de saúde do Supabase Auth.
- Presença da impressora Windows `Argox OS-2140 PPLA`, lendo nome, driver, porta, compartilhamento e status via `Get-Printer`.

## O que NÃO faz

- Não chama a Edge Function `print-agent`.
- Não chama as RPCs `claim_next_label_job` ou `complete_label_job`.
- Não chama `emit_label`.
- Não reivindica, atualiza ou conclui trabalhos.
- Não envia comandos ao spooler para imprimir.
- Não usa `service_role`, senha, token do agente ou qualquer chave secreta.

## Requisitos

- Windows 10/11.
- Node.js 20 ou superior.
- A impressora deve estar instalada no Windows para que a consulta local possa encontrá-la.

## Executar no computador Conversao

Abra PowerShell na pasta `agent-windows`:

```powershell
$env:SUPABASE_URL = "https://eoakhhfoyxiczggzigig.supabase.co"
$env:PRINTER_NAME = "Argox OS-2140 PPLA"
npm run dry-run
```

O script usa apenas variáveis de ambiente desta sessão. O arquivo `.env.example` serve como referência de configuração; esta versão ainda não carrega arquivos `.env` automaticamente.

## Resultado esperado

O relatório mostra o nome do computador, a conectividade HTTPS com Supabase e os dados da impressora encontrada pelo Windows. Se algum teste falhar, o programa informa qual item precisa ser verificado. Um HTTP diferente de sucesso será apresentado para diagnóstico, sem tentativa de autenticação ou de acesso à fila.

## Próxima etapa (ainda não incluída)

Após validar este diagnóstico, será necessário preparar uma verificação autenticada e estritamente somente leitura no servidor antes de qualquer operação de fila. O uso de `claim` altera a fila e cria uma tentativa, portanto não será usado em modo dry-run. A ativação de reivindicação, conclusão de trabalhos e impressão física exigirá etapas próprias de revisão e autorização.
