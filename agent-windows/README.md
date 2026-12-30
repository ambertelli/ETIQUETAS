# Agente Windows Trópicos — diagnóstico, consulta e integração PPLA protegida

## 1. Diagnóstico local
`npm run dry-run` verifica o computador, a conexão HTTPS com o Supabase Auth e a presença da impressora Windows `Argox OS-2140 PPLA`. Não acessa a fila nem envia dados ao spooler.

## 2. Consulta agregada da fila (somente leitura)
`npm run queue-status` chama `print-agent-status`, que devolve apenas contagens. Não reivindica, altera ou conclui trabalhos.

Variáveis: `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `PRINT_AGENT_STATUS_TOKEN`.

## 3. Prévia SVG fictícia
`npm run test-label-preview` cria uma etiqueta fictícia local 100 × 150 mm. Não acessa Supabase nem impressora.

## 4. Integração da fila PPLA — bloqueada por padrão
A implementação experimental usa a Edge Function existente `print-agent`, autenticada por `PRINT_AGENT_TOKEN`. A chave `service_role` permanece exclusivamente no servidor Supabase. O agente reivindica no máximo um trabalho por execução, envia PPLA RAW para `Argox OS-2140 PPLA` e registra `printed`, `failed` ou `uncertain`.

**Não executar em produção nesta etapa.** O comando `npm run queue-print` exige `ENABLE_QUEUE_PRINT=true`, token dedicado e endpoint implantado. O valor padrão é `false`. A integração ainda precisa de revisão e validação do formato dos dados da etiqueta antes de ativação.

Se houver timeout ou resultado ambíguo após o início do envio, o agente registra `uncertain` e não repete automaticamente. A expiração do lease também leva a `uncertain`, nunca retorna o trabalho automaticamente para pendente. A resposta `printed` significa que o spooler RAW aceitou os bytes; o operador ainda deve conferir a saída física.

O gerador usa os campos atuais de `LabelData`: `customer`, `paperType`, `lot`, `date`, `shift`, `bobNumber`, `measure`, `weight` e `operator`. A codificação de barcode/QR não está incluída nesta primeira integração e deve ser validada separadamente.

## 5. Testes
Execute `npm test`. Os testes da integração usam respostas simuladas e não reivindicam trabalhos reais nem acessam a impressora.

## Segurança
- Nunca copie tokens, `service_role` ou secrets para o GitHub ou para mensagens.
- Não habilite `ENABLE_QUEUE_PRINT` nem execute `queue-print` sem liberação operacional explícita.
- Um trabalho incerto exige conferência manual; não reimprimir automaticamente.
