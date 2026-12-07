---
name: sdd-implement
description: Implementa exatamente 1 tarefa atômica do Kanban por ciclo, validando ambiguidades contra a spec, respeitando o escopo negativo, escrevendo testes e rodando checks antes de concluir.
---

# Implementação Guiada por Spec e Kanban

Use esta skill para construir funcionalidades a partir de `.alicerce/kanban.json` após a spec e a arquitetura estarem definidas.

## Fluxo Obrigatório por Tarefa

1. **Selecionar 1 tarefa atômica** (`alicerce kanban list`) na coluna `backlog` ou `spec`, priorizando `MUST` antes de `SHOULD`/`COULD`.
   - Mova a tarefa para `in_progress`:
     ```bash
     alicerce kanban move <ID> in_progress
     ```
2. **Checar contra `docs/specs/00-spec.md` e `docs/security/threat-model.md`**:
   - Se encontrar prioridade ambígua, requisito conflitante ou necessidade fora do escopo negativo, **pare e pergunte ao usuário** em vez de adivinhar.
3. **Implementar de forma incremental + Testes**:
   - Escreva o código mínimo e limpo para atender aos `REQ-xx` da tarefa.
   - Crie ou atualize testes automatizados cobrindo o caminho feliz e casos de borda/erro (ver `test-strategy-tdd`).
   - Se introduzir nova variável de ambiente ou dependência, atualize `.env.example` e `.gitignore` imediatamente.
4. **Validar antes de marcar como verificada**:
   ```bash
   alicerce gate pre-push
   ```
   - Mova para `verify` (e `done` após validação/QA guiado):
     ```bash
     alicerce kanban move <ID> verify
     ```
5. Nunca agrupe múltiplas funcionalidades grandes sem validar a anterior.
