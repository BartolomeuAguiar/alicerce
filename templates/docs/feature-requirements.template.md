# Requisitos da Feature — {{FEATURE_TITLE}}

- **Slug**: `{{FEATURE_SLUG}}`
- **Status**: Em Refinamento
- **Escopo Negativo**: _Liste explicitamente o que NÃO faz parte desta feature._

## Histórias de Usuário
- Como _<perfil>_, quero _<capacidade>_, para _<benefício mensurável>_.

## Requisitos Testáveis (Sintaxe EARS)

> Use a estrutura EARS (`WHEN ... SHALL`, `IF ... THEN ... SHALL`, `WHILE ... SHALL`, `WHERE ... SHALL`) para evitar ambiguidades.

- **{{REQ_PREFIX}}-01 (MUST)**: WHEN o usuário acionar a ação principal de `{{FEATURE_SLUG}}` com dados válidos, THE SYSTEM SHALL persistir o resultado e retornar confirmação sem expor dados sensíveis.
- **{{REQ_PREFIX}}-02 (MUST)**: IF uma entrada inválida ou não autorizada for enviada para `{{FEATURE_SLUG}}`, THEN THE SYSTEM SHALL rejeitar a operação com erro estruturado e manter o estado íntegro.
- **{{REQ_PREFIX}}-03 (SHOULD)**: WHILE a operação estiver em andamento na interface, THE SYSTEM SHALL indicar progresso e manter acessibilidade por teclado.
