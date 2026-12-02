# Agente de impressão — Etiquetas Industriais Trópicos

## Objetivo

Executar no computador Windows 10 Pro chamado `Conversao`, conectado por USB à Argox OS-2140 PPLA, a impressão dos trabalhos autorizados que aguardam na fila do Supabase.

## Estado desta etapa

Este documento registra o plano técnico. **O agente ainda não está instalado nem operacional.** Nenhuma impressão é iniciada por este arquivo.

## Arquitetura prevista

1. O aplicativo web continua emitindo trabalhos pela função existente `public.emit_label`.
2. Uma API segura no Supabase (Edge Function) autentica o agente local com um segredo próprio.
3. Uma função SQL atômica reivindica um único trabalho pendente por vez, usando bloqueio de linha e prazo de lease, para impedir que dois agentes processem o mesmo trabalho.
4. O agente local consulta a API periodicamente e envia a etiqueta ao spooler do Windows, usando a impressora compartilhada/instalada.
5. O agente confirma o resultado à API. Trabalhos não reivindicados permanecem pendentes enquanto o computador estiver desligado.

## Regras de segurança e operação

- A chave `service_role` nunca pode ser colocada no navegador, no repositório, em variáveis `VITE_*` ou no computador local.
- O agente terá apenas um token dedicado, guardado localmente no Windows e validado pela Edge Function.
- Não abrir acesso anônimo à tabela `label_print_jobs`.
- Não alterar nem reiniciar sequências mensais existentes.
- Não apagar nem modificar receitas ou trabalhos já registrados.
- Um trabalho só será marcado como impresso depois que o envio ao spooler for confirmado.
- Se houver falha ambígua (por exemplo, o Windows aceitar a impressão e o agente cair antes de confirmar no banco), o trabalho deve ficar em estado de revisão; não deve ser reimpresso automaticamente, para reduzir risco de etiqueta duplicada.
- A linguagem e o método de impressão precisam ser validados para a Argox OS-2140 PPLA e o driver Windows instalado. Não presumir que comandos ZPL, EPL ou DPL sejam compatíveis.

## Etapas de implementação

1. Criar a API segura e a migration aditiva para reivindicação/confirmacão de trabalhos.
2. Revisar a migration e confirmar o projeto Supabase correto antes de qualquer aplicação.
3. Criar o agente Windows e os arquivos de configuração sem incluir segredos.
4. Instalar no computador `Conversao` e configurar inicialização automática.
5. Fazer validação sem consumir uma numeração de produção e sem impressão física.
6. Só realizar impressão física após autorização explícita do usuário.

## Banco correto

Projeto Supabase exclusivo de Etiquetas: `eoakhhfoyxiczggzigig`.

Não utilizar bancos de outros projetos.
