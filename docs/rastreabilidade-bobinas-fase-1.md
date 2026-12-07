# Rastreabilidade individual de bobinas — fase 1

## Objetivo
Preparar uma identificação individual estável para cada bobina e uma base segura para liberar consulta temporária a clientes.

## Identificador
Cada emissão já cria `label_print_jobs.id` como UUID. Esse identificador é único por trabalho/bobina e será usado no endereço do QR Code. O número sequencial da bobina continua sendo o identificador operacional visível.

## Segurança definida
- A consulta interna continua exigindo login e respeita as políticas existentes de operador/administrador.
- A tabela `bobina_access_grants` guarda apenas o hash SHA-256 do token, nunca o token original.
- Cada autorização está vinculada a uma única bobina, a um cliente informado, tem vencimento e pode ser revogada.
- A tabela não concede leitura direta a `anon` nem a `authenticated`; a gestão e validação serão feitas por Edge Functions com verificação explícita de administrador.
- Nenhuma consulta pública é habilitada nesta fase.

## Fora do escopo desta fase
- Não gera nem envia tokens.
- Não cria página pública de consulta.
- Não altera a função `emit_label`, a sequência mensal, a fila, o agente Windows ou o spooler.
- Não ativa impressão física.
- Não aplica migrations no Supabase.

## Próximas entregas
1. Endpoint administrativo para emitir/revogar autorização temporária.
2. Endpoint de consulta que valida hash, vencimento e revogação e retorna somente dados permitidos.
3. QR Code com link para a consulta autenticada da bobina.
4. Histórico interno e fluxo de leitura de bobinas no carregamento.
5. Relatórios PDF e Excel do carregamento.
