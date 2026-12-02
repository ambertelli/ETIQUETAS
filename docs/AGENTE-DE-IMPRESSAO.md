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

## Reimpressão e tratamento de falhas

- O operador poderá solicitar reimpressão e deverá selecionar um motivo: etiqueta rasurada, impressão apagada/fraca, etiqueta em branco, falha de comunicação, falta de mídia/ribbon ou outro.
- O administrador poderá consultar o histórico completo de impressões e reimpressões, incluindo operador, data/hora, motivo, resultado e número de tentativas.
- A reimpressão será um novo registro de tentativa vinculado ao trabalho original. Ela manterá o mesmo número de bobina e os mesmos dados da etiqueta original, salvo correção explicitamente autorizada e registrada.
- Reimprimir não poderá chamar `public.emit_label` nem incrementar a sequência mensal. Assim, uma reimpressão nunca consumirá uma nova numeração.
- O operador poderá solicitar; o administrador poderá acompanhar e auditar as solicitações. A política de aprovação antes de enviar a reimpressão será definida na implementação da tela e da API, sem presumir autorização automática.
- Falhas técnicas antes de o trabalho chegar ao spooler poderão ser tentadas novamente com limite e registro de cada tentativa.
- Se o spooler aceitar o trabalho, mas o agente perder a comunicação antes de confirmar no Supabase, o resultado será marcado como incerto/pendente de conferência. Não reimprimir automaticamente nessa situação, para evitar duplicidade.
- O sistema não consegue detectar sozinho se a etiqueta física saiu rasurada ou apagada. O operador deverá inspecioná-la e registrar o problema.

## Regras de segurança e operação

- A chave `service_role` nunca pode ser colocada no navegador, no repositório, em variáveis `VITE_*` ou no computador local.
- O agente terá apenas um token dedicado, guardado localmente no Windows e validado pela Edge Function.
- Não abrir acesso anônimo à tabela `label_print_jobs`.
- Não alterar nem reiniciar sequências mensais existentes.
- Não apagar nem modificar receitas ou trabalhos já registrados.
- Um trabalho só será marcado como impresso depois que o envio ao spooler for confirmado.
- A linguagem e o método de impressão precisam ser validados para a Argox OS-2140 PPLA e o driver Windows instalado. Não presumir que comandos ZPL, EPL ou DPL sejam compatíveis.

## Etapas de implementação

1. Criar a API segura e a migration aditiva para reivindicação/confirmacão de trabalhos e histórico de tentativas/reimpressões.
2. Revisar a migration e confirmar o projeto Supabase correto antes de qualquer aplicação.
3. Criar o agente Windows e os arquivos de configuração sem incluir segredos.
4. Instalar no computador `Conversao` e configurar inicialização automática.
5. Fazer validação sem consumir uma numeração de produção e sem impressão física.
6. Só realizar impressão física após autorização explícita do usuário.

## Banco correto

Projeto Supabase exclusivo de Etiquetas: `eoakhhfoyxiczggzigig`.

Não utilizar bancos de outros projetos.
