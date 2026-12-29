# Agente Windows Trópicos — diagnóstico, prévia e teste PPLA isolado

Esta etapa mantém a fila de produção separada da impressão de teste. Nenhum comando existente consulta ou reivindica trabalhos para imprimir.

## 1. Diagnóstico local

`npm run dry-run` verifica o computador, a conexão HTTPS com o Supabase Auth e a presença da impressora Windows `Argox OS-2140 PPLA` via `Get-Printer`. Não acessa a fila nem envia dados ao spooler.

## 2. Consulta agregada da fila (somente leitura)

`npm run queue-status` chama a Edge Function `print-agent-status`, que devolve apenas contagens por situação. Não reivindica, altera ou conclui trabalhos.

Variáveis locais necessárias:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (chave pública anon/publishable)
- `PRINT_AGENT_STATUS_TOKEN` (token privado da função de status)

O token privado deve permanecer fora do GitHub e não deve ser compartilhado por mensagem. A chave `service_role` permanece exclusivamente no servidor Supabase; nunca a coloque no Windows ou no frontend.

## 3. Prévia SVG fictícia

`npm run test-label-preview` cria um arquivo SVG local de 100 × 150 mm com cliente, lote e bobina fictícios. Não usa dados reais da fila, não consulta o Supabase e não altera receitas ou sequências.

## 4. Módulo PPLA isolado — ainda sem ativação física

O novo arquivo `src/ppla-test-label.mjs` contém:
- `createPplaTestLabel()`: gera uma única etiqueta fixa de teste, em PPLA, com dados fictícios;
- `buildPowerShellRawPrintCommand()`: prepara o transporte RAW do Windows Spooler, limitado ao nome `Argox OS-2140 PPLA`;
- `printPplaTestLabel()`: caminho protegido que exige Windows, `ENABLE_TEST_PRINT=true` e confirmação explícita do chamador.

**Não existe comando npm para imprimir e o módulo não é chamado por `dry-run`, `queue-status` ou pela prévia SVG.** Não executar a impressão física nesta etapa. Antes disso, o payload e as coordenadas métricas devem ser conferidos em bancada com uma autorização específica. O código não recebe dados da fila, não chama `claim_next_label_job`, `complete_label_job` ou `emit_label`, e não imprime etiquetas de produção.

A linguagem PPLA e o modo métrico seguem a documentação técnica Argox. O transporte usa a API RAW do Windows Spooler; a aceitação do trabalho pelo spooler não equivale à confirmação física de impressão.

## Testes automatizados

```powershell
npm test
```

Os testes verificam o payload fictício, a contagem de uma cópia, o bloqueio de impressoras diferentes, o transporte RAW e a exigência de opt-in/confirmação. Os testes não acessam a impressora.

## Garantias desta etapa

- `dry-run`: diagnóstico local; sem fila e sem spooler.
- `queue-status`: somente contagens de leitura; sem claim/complete.
- `test-label-preview`: cria somente um SVG local com dados fictícios.
- `ppla-test-label`: gera apenas um payload fictício; impressão física bloqueada sem opt-in e confirmação explícita.
- Nenhum caminho desta etapa acessa ou altera trabalhos, receitas, dados de produção ou numeração de bobinas.
- A integração com a fila e a impressão automática de produção permanecem fora do escopo desta PR.
