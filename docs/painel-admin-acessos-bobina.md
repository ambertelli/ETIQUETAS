# Painel administrativo de acesso temporário por bobina

## Escopo desta etapa

- Adiciona a seção **Acessos** somente ao menu de usuários com perfil `admin`.
- A Edge Function `bobina-access` passa a aceitar a ação administrativa `list`.
- A ação `list` valida o JWT e o perfil no servidor antes de consultar dados com `service_role`.
- A lista retorna até 100 trabalhos com `print_status = printed` e autorizações, sem retornar hashes de tokens ou dados do operador.
- O administrador seleciona uma bobina, define validade entre 1 e 30 dias e solicita a emissão.
- O token bruto é usado uma vez para montar o link e aparece somente na tela após a emissão. O banco armazena apenas o hash.
- O administrador pode copiar o link e revogar autorizações ativas.

## Segurança

- A interface oculta a seção para operadores, mas a autorização real é feita novamente pela Edge Function.
- As ações `list`, `issue` e `revoke` exigem perfil administrativo no servidor.
- A emissão continua limitada a bobinas com status `printed` e confere o cliente informado com o cliente registrado.
- A tela não lê diretamente `bobina_access_grants` nem `label_print_jobs`; usa somente a Edge Function.
- O token não é persistido no navegador nem pode ser recuperado depois que a tela é fechada. Se o link for perdido, emita uma nova autorização.
- A URL usa o endereço atual do sistema, acrescenta `?consulta-bobina=1` e coloca a credencial no fragmento `#token=...`. O fragmento não é enviado ao servidor HTTP; a página remove o token da barra de endereço após validar a consulta.

## Limites e validação pendente

- A lista é limitada às 100 bobinas impressas mais recentes e às 100 autorizações mais recentes. Esta etapa não implementa pesquisa/paginação.
- O status de impressão precisa estar efetivamente confirmado como `printed`; trabalhos pendentes, falhos ou incertos não podem receber link.
- A migration de grants e a migration de rate limit precisam estar aplicadas no projeto Supabase correto antes do deploy da função.
- A Edge Function precisa ser publicada após a revisão e o merge das dependências.
- A tabela de rate limit ainda não possui rotina de limpeza/retention; definir retenção e limpeza periódica antes de habilitar consulta pública em escala.
- Antes de produção, confirmar que `cf-connecting-ip`/`x-real-ip` é preenchido pelo gateway com valor confiável e não controlável pelo cliente; sem IP confiável, a consulta deve falhar fechada.
- Validar no ambiente real: administrador e operador, emissão, expiração, consulta com token, revogação e tentativa de emissão para bobina não impressa.
- Nenhuma impressão, alteração da fila, consumo de sequência ou alteração do agente Windows faz parte desta etapa.

## CI

O workflow `.github/workflows/bobina-lookup-checks.yml` também é acionado quando o painel `src/App.tsx` ou a função `bobina-access` são alterados. Executa `npm run build`; o workflow de acesso temporário executa `deno check` e as verificações de segurança.
