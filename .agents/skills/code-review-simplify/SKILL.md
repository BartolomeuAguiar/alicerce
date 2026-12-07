---
name: code-review-simplify
description: Agente revisor independente (inspirado no BenPerel review-agent/simplify e Cheasee-Pi Auditor): valida diff contra constitution.md, EARS, OWASP e simplicidade, aplicando Autonomy Gates por tamanho.
---

# Code Review Independente e Simplificação

Use esta skill quando uma tarefa atingir a coluna `verify` ou antes de aceitar um Pull Request / merge de worktree.

## Critérios de Revisão

1. **Conformidade com `docs/constitution.md` e `docs/steering.md`**:
   - A mudança respeitou o escopo negativo e os contratos declarados?
   - Há micro-specs `.sdd` ou requisitos EARS afetados que precisam de atualização?
2. **Simplificação (KISS)**:
   - Elimine código morto, duplicação óbvia, abstrações prematuras e comentários redundantes.
3. **Autonomia por Tamanho (`XS/S` vs `M/L/XL`)**:
   - Execute o gate completo e o analisador:
     ```bash
     alicerce gate all
     alicerce spec analyze
     ```
   - Se a tarefa for `xs` ou `s` e todos os gates passarem: registre revisão e conclua (`alicerce kanban move <ID> done`).
   - Se a tarefa for `m`, `l` ou `xl`: mova ou escale para revisão humana obrigatória (`alicerce kanban move <ID> human_review`) e aguarde aprovação explícita (`alicerce kanban approve <ID> --done`).
4. Nunca aprove ou dê merge quando houver achados `CRITICAL` ou `HIGH`.
