---
name: subagent-orchestrator
description: Coordena fluxo de papéis/subagentes (Researcher, Architect, TestDesigner, Developer, Reviewer, Auditor) com economia de tokens (context + compact), WIP Limits do Kanban e Git Worktrees isolados.
---

# Orquestrador de Pipeline e Economia de Tokens

Use esta skill em tarefas complexas ou multi-módulo para executar com máximo isolamento, baixo gasto de tokens e controle estrito de WIP.

## Pipeline Recomendado

1. **Respeitar Hard WIP Limits**:
   - Consulte `alicerce kanban list` antes de puxar novas tarefas e mantenha no máximo 3 tarefas em `in_progress`.
   - Verifique dependências em `blockedBy` — nunca puxe tarefa bloqueada.
2. **Empacotar Contexto Mínimo (Budget)**:
   ```bash
   alicerce context <caminho> --feature <slug> --budget 4000
   ```
3. **Isolamento por Git Worktree** (para trabalho paralelo seguro):
   ```bash
   alicerce worktree start <TASK-ID>
   ```
4. **Papéis do Ciclo**:
   - **Researcher**: mapeia arquivos relevantes e `.sdd` sem editar código.
   - **Architect**: valida design (`docs/specs/<slug>/design.md`) e ADRs.
   - **TestDesigner**: define testes a partir dos critérios EARS (`REQ-*`).
   - **Developer**: implementa dentro do worktree usando `alicerce compact -- <cmd>` nos testes/git para poupar 60-90% de tokens.
   - **Reviewer / Auditor**: executa `code-review-simplify` e `alicerce worktree finish <TASK-ID> --remove`.
5. Sempre verifique o rastro de evidências no final com `alicerce ledger verify`.
