# Página de consulta de bobina — fase 3

## Objetivo

Disponibilizar uma página responsiva para o cliente consultar uma bobina por um link temporário autorizado, sem precisar criar usuário ou entrar no sistema interno.

## Como abrir

A página usa a própria rota da aplicação, compatível com a publicação estática atual:

```
https://SEU-DOMINIO/ETIQUETAS/?consulta-bobina=1#token=TOKEN_TEMPORARIO
```

O QR Code ou link compartilhado deverá conter essa URL depois que o administrador emitir a autorização na API `bobina-access`.

## Funcionamento

- A aplicação detecta `consulta-bobina=1` antes de abrir o login interno.
- A página envia o token para a ação `lookup` da Edge Function `bobina-access`.
- O servidor continua responsável por validar hash, validade, revogação e limite de tentativas.
- A interface mostra somente os campos de etiqueta permitidos pela API: cliente, tipo de papel, lote, data, turno, número da bobina, medida e peso.
- Não mostra operador, UUID interno, dados de fila ou informações administrativas.
- Link inválido, vencido, revogado ou sem token recebe mensagem genérica, sem revelar qual validação falhou.
- Nenhuma chave service_role é utilizada no navegador.

## Limites e pré-requisitos

- Esta página não emite nem revoga autorizações; isso continua restrito à API administrativa.
- A API e as migrations dos PRs anteriores ainda precisam ser revisadas, aplicadas e implantadas no projeto Supabase correto antes de uso real.
- O token é uma credencial de acesso: compartilhe o link somente com o cliente autorizado e revogue a autorização quando necessário.
- Links novos carregam o token no fragmento (`#token=`), que não é enviado ao servidor HTTP nem incluído no cabeçalho Referer; a página remove o token da barra de endereço após validar a consulta. Links antigos com `&token=` continuam aceitos temporariamente por compatibilidade.
- A integração automática do token no QR impresso depende de uma etapa posterior, pois o fluxo atual de emissão não disponibiliza à interface uma URL permanente/temporária pronta para a etiqueta.
- Não altera `emit_label`, numeração mensal, fila, agente Windows, spooler ou impressora.
- Não realiza impressão física nem modifica dados do Supabase.

## Testes necessários antes de produção

1. Abrir link válido e confirmar somente os campos permitidos.
2. Testar token inexistente, expirado e revogado.
3. Confirmar resposta de limite de tentativas e comportamento quando o gateway não fornece IP confiável.
4. Verificar no navegador que a rota de consulta não exige sessão, mas a aplicação interna continua exigindo login.
5. Testar em celular e computador.
