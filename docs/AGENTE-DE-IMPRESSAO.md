# Agente de impressão — Etiquetas Industriais Trópicos

## Ambiente
O destino planejado é o computador Windows 10 Pro `Conversao`, conectado por USB à Argox OS-2140 PPLA. O banco de dados é o projeto Supabase `eoakhhfoyxiczggzigig`.

## Componentes existentes
- `public.emit_label` registra o trabalho e mantém a sequência mensal.
- `public.claim_next_label_job` reivindica atomicamente um único trabalho e cria lease/tentativa.
- `public.complete_label_job` registra `printed`, `failed` ou `uncertain`.
- A Edge Function `print-agent` autentica o agente pelo segredo dedicado `PRINT_AGENT_TOKEN`; a chave `service_role` fica somente no servidor.
- A Edge Function `print-agent-status` continua separada e somente leitura.

## Implementação isolada na branch de integração
A branch `implementacao/integracao-fila-ppla-segura` contém o fluxo experimental:
1. Consulta `print-agent` e reivindica no máximo um trabalho por execução.
2. Converte os campos atuais `customer`, `paperType`, `lot`, `date`, `shift`, `measure`, `weight` e `operator` para texto PPLA, usando `bobina_number` e `recipe_name` retornados pelo banco.
3. Envia RAW ao spooler Windows, limitado à impressora `Argox OS-2140 PPLA`.
4. Confirma o resultado por lease; não faz retry automático quando o envio fica ambíguo.

O comando `npm run queue-print` permanece bloqueado sem `ENABLE_QUEUE_PRINT=true`. A implementação não deve ser ativada, implantada ou executada contra a fila de produção antes de revisão, validação do formato completo da etiqueta (inclusive barcode/QR) e autorização operacional específica.

## Tratamento de falhas
- Falha identificada antes de enviar os dados PPLA: registra `failed`.
- Erro ou timeout do spooler depois de iniciar a operação: registra `uncertain`.
- Perda de comunicação após claim/print: o lease expirado passa para `uncertain` pela função SQL.
- `uncertain` exige conferência manual; não retorna automaticamente para `pending` e não é reimpresso automaticamente.
- O estado `printed` confirma que o spooler RAW aceitou os bytes; não comprova sozinho a saída física. O operador deve conferir a etiqueta.

## Segurança
- Nunca colocar `service_role`, `PRINT_AGENT_TOKEN` ou outros secrets no GitHub, navegador ou mensagens.
- O token privado deve existir apenas no secret da Edge Function e no arquivo local `.env`, que não é versionado.
- A consulta de status não reivindica nem altera trabalhos.
- A branch de integração não aplica migrations, não faz deploy e não altera a fila real.
- Não reiniciar nem alterar sequências mensais ou receitas existentes.

## Validação pendente
- Confirmar os nomes e o conteúdo de todos os campos reais da etiqueta, incluindo barcode/QR.
- Executar os testes automatizados e a verificação de tipos no CI.
- Revisar a disposição PPLA e validar em bancada com etiqueta fictícia, somente após autorização específica.
- Só depois planejar ativação controlada do agente de produção.
