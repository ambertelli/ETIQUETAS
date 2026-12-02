# Relatórios de Produção — Etiquetas Industriais Trópicos

## Objetivo

Criar no aplicativo um módulo de relatórios integrado aos registros de etiquetas emitidas, permitindo consultar a produção e exportar os dados.

## Permissões aprovadas

- Administradores podem criar, renomear, configurar, ativar/desativar e definir quais campos são obrigatórios.
- Operadores podem preencher e editar os campos que o administrador liberar.
- O sistema deve registrar histórico de alterações: usuário, data/hora, campo, valor anterior e valor novo.
- O número original da bobina/etiqueta e os dados de rastreabilidade não podem ser alterados livremente. Correções excepcionais devem ter permissão específica e trilha de auditoria.

## Colunas iniciais do relatório

- Data de produção/emissão.
- Número da bobina/etiqueta.
- Nome do cliente.
- Lote da matéria-prima.

## Campos adicionais

O administrador poderá criar campos personalizados, com nome, tipo de dado (texto, número, data, lista de opções ou observação), obrigatoriedade e permissão de edição. Exemplos: tipo de papel, medida, peso, turno, operador, máquina e observações.

Os campos já existentes nos dados da etiqueta devem ser reaproveitados quando possível, evitando duplicidade de informação. Campos personalizados precisam ser armazenados de forma estruturada e vinculados ao registro correto.

## Consultas e exportação

- Filtros por período, cliente, lote, número de bobina/etiqueta e operador.
- Visualização em tela com colunas configuráveis.
- Exportação para Excel e PDF.
- Preservar os dados históricos mesmo quando um campo for desativado; não apagar valores antigos ao alterar a configuração do relatório.

## Cuidados de implementação

- Usar o banco Supabase exclusivo do projeto Etiquetas (`eoakhhfoyxiczggzigig`).
- Fazer alterações por migrations aditivas e revisar o SQL antes de aplicar.
- Não modificar nem apagar receitas, etiquetas emitidas ou sequências existentes.
- Não permitir que a edição de campos personalizados altere o número original da bobina ou consuma nova numeração.
- Não aplicar migrations automaticamente sem confirmação do usuário sobre o projeto correto.

## Estado

Requisitos aprovados pelo usuário. O módulo ainda não foi implementado; este documento registra o escopo acordado.
