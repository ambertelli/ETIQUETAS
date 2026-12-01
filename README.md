# Etiquetas Industriais — Trópicos

Aplicação web para cadastro de produtos, modelos de etiquetas, preparação de impressões e rastreabilidade industrial.

## Estado atual

Esta é a primeira estrutura visual (versão 0.1.0), criada no repositório independente `ambertelli/ETIQUETAS`.

- Painel inicial e navegação.
- Cadastro demonstrativo de produtos.
- Modelos ilustrativos com dimensões editáveis em etapa futura.
- Tela de preparação e pré-visualização ilustrativa.
- Argox OS-2140 identificada como impressora-alvo.

**Importante:** nesta etapa os dados são temporários, mantidos apenas no estado da página. Ainda não há Supabase conectado nem envio real para a impressora.

## Desenvolvimento

```bash
npm install
npm run dev
npm run build
```

## Próximas etapas

1. Confirmar as dimensões reais das etiquetas e o tipo de mídia/sensor.
2. Implementar persistência e autenticação com um projeto Supabase exclusivo deste sistema.
3. Construir editor visual de modelos (texto, campos variáveis, código de barras e QR).
4. Implementar agente de impressão para Windows 11 e validar protocolo/linguagem da Argox OS-2140 (PPLA/PPLB/PPLZ).
5. Registrar fila e histórico de impressão, com confirmação do agente local.
