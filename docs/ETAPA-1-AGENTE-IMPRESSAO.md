# Etapa 1 — API segura e fila do agente

Esta etapa prepara a comunicação entre o Supabase e o futuro serviço Windows. Ela **não imprime etiquetas** e não deve ser considerada uma integração operacional.

## Arquivos desta etapa

- Migration aditiva `20261202000100_print_agent_queue.sql`: adiciona lease, estado `uncertain` e auditoria de tentativas sem apagar receitas, trabalhos ou sequências.
- Edge Function `print-agent`: autentica o agente por token dedicado e oferece ações `claim` e `complete`.
- O agente Windows e a integração com o spooler ainda precisam ser desenvolvidos e testados.

## Segurança

1. O projeto Supabase correto é `eoakhhfoyxiczggzigig`.
2. Configurar os segredos da Edge Function no painel Supabase:
   - `PRINT_AGENT_TOKEN`: token aleatório forte, exclusivo do agente.
   - `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`: variáveis fornecidas pelo ambiente Supabase; nunca copiar para o agente, navegador ou GitHub.
3. O token do agente não deve ser publicado no repositório nem enviado em conversas.
4. A função usa a chave de serviço apenas no servidor para chamar RPCs restritas.

## Comportamento contra duplicidade

- A reivindicação é atômica e cria uma tentativa auditável.
- Se o agente perder o lease, o trabalho passa para `uncertain`; ele não volta automaticamente para a fila.
- A conclusão exige o token de lease da tentativa ativa.
- A migration não chama `emit_label`, não incrementa sequência e não inicia impressão.

## Antes de aplicar

Revisar o SQL e confirmar o identificador do projeto no painel Supabase. Não executar esta migration em outro projeto. Após aprovação, aplicar a migration manualmente e fazer testes de API sem conectar o spooler ou imprimir etiquetas reais.

## Ainda não implementado

- Serviço/daemon Windows no computador `Conversao`.
- Renderização de etiqueta e compatibilidade efetiva com o driver Argox OS-2140 PPLA.
- Interface de histórico, reimpressão autorizada e relatórios.
- Teste físico (depende de autorização expressa).
