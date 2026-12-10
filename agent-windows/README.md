# Agente Windows Trópicos — diagnóstico e prévia segura

Esta etapa oferece três comandos independentes. Nenhum deles imprime etiquetas.

## 1. Diagnóstico local

`npm run dry-run` verifica o computador, a conexão HTTPS com o Supabase Auth e a presença da impressora Windows `Argox OS-2140 PPLA` via `Get-Printer`. Não acessa a fila nem envia dados ao spooler.

## 2. Consulta agregada da fila (somente leitura)

`npm run queue-status` chama a Edge Function `print-agent-status`, que devolve apenas contagens por situação. Não reivindica, altera ou conclui trabalhos.

Variáveis locais necessárias:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (chave pública anon/publishable)
- `PRINT_AGENT_STATUS_TOKEN` (token privado da função de status)

O token privado deve permanecer fora do GitHub e não deve ser compartilhado por mensagem. A chave `service_role` permanece exclusivamente no servidor Supabase; nunca a coloque no Windows ou no frontend.

## 3. Prévia isolada de etiqueta fictícia

Execute:

```powershell
npm run test-label-preview
```

O comando cria o arquivo `tropicos-etiqueta-teste.svg` na pasta temporária do Windows e mostra o caminho completo. Abra esse arquivo no navegador para conferir o desenho.

A prévia tem dimensões físicas declaradas de **100 × 150 mm** e contém somente dados fictícios, incluindo cliente, papel, lote e bobina de teste. Não usa dados reais da fila, não consulta o Supabase e não altera receitas ou sequências.

**Importante:** esta etapa gera apenas uma prévia visual SVG. Ela não gera arquivo PPLA/PRN, não chama o driver, não acessa o spooler e não imprime. A impressão física exige uma implementação separada e autorização específica.

## Testes automatizados

```powershell
npm test
```

Os testes verificam dimensões, identificação dos dados fictícios e ausência de conteúdo executável ou referências a comandos de impressão.

## Garantias desta etapa

- `dry-run`: diagnóstico local; sem fila e sem spooler.
- `queue-status`: somente contagens de leitura; sem claim/complete.
- `test-label-preview`: cria somente um SVG local com dados fictícios.
- Nenhum desses comandos chama `claim_next_label_job`, `complete_label_job`, `emit_label` ou o spooler de impressão.
- Nenhum comando altera trabalhos, receitas, dados de produção ou numeração de bobinas.
- A impressão automática continua desativada e fora do escopo desta etapa.
