# AGENTS.md — Contrato Universal do Projeto (Alicerce v2 / Vibe Coding Sólido)

Este repositório usa **Spec-Driven Development (SDD)** com Constituição, micro-specs `.sdd`, Kanban com guardrails, economia de tokens e travas determinísticas de segurança, compatibilidade e testes.

## Regras Inegociáveis

1. **Constituição & Spec antes de código**: respeite `docs/constitution.md`, `docs/steering.md`, `docs/specs/00-spec.md` e features em `docs/specs/<slug>/` antes de codar.
2. **Escopo Negativo e Ambiguidades**: nunca implemente itens fora do escopo; marque lacunas como `[NEEDS CLARIFICATION]` e resolva via `sdd-clarify` (`alicerce spec analyze`).
3. **Kanban com Guardrails (WIP, `blockedBy`, Tamanho)**: trabalhe 1 tarefa por vez respeitando `in_progress <= 3` e `human_review` obrigatório para tamanhos `M/L/XL`.
4. **Segredos e `.env` proibidos**: nunca leia, imprima ou versione `.env` ou chaves privadas (`*.pem`, `*.key`); use apenas `.env.example`.
5. **Proibido burlar Quality Gates**: nunca desabilite testes, guardrails ou verificações de segurança.
6. **Contexto mínimo & `.gitignore`**: use `alicerce context` / `alicerce compact --` para poupar tokens e audite `.gitignore` + `git ls-files` antes de commitar.

## Comandos Verificáveis

```bash
npm test                                    # Suíte automatizada (node --test)
node bin/alicerce.mjs doctor                # Diagnóstico (stacks, harnesses, constituição, ledger)
node bin/alicerce.mjs spec analyze          # Consistência cruzada REQ-xx / Kanban / EARS
node bin/alicerce.mjs context <path>        # Context pack enxuto com budget de tokens
node bin/alicerce.mjs compact -- <cmd>      # Executa e compacta saída (60-90% menos tokens)
node bin/alicerce.mjs gate all              # Gate completo (segredos, segurança, compatibilidade, testes)
node bin/alicerce.mjs ledger verify         # Verifica integridade SHA-256 do Evidence Ledger
node bin/alicerce.mjs studio                # Interface Web local em http://127.0.0.1:4173
```

## Índice de Skills (`.agents/skills/` ↔ `.claude/skills/`)

- **Bootstrap & Orquestração**: `project-init`, `harness-sync`, `teacher-mentor` (`/helpchat`), `subagent-orchestrator`
- **SDD, Clarificação & Design**: `sdd-interview`, `sdd-clarify`, `sdd-architecture`, `sdd-design-handoff`, `sdd-implement`, `sdd-bugfix`
- **Segurança & Revisão**: `sec-secrets-gitignore`, `sec-owasp-audit`, `sec-deps-supply-chain`, `sec-pre-release-gate`, `code-review-simplify`
- **Compatibilidade, Testes & Release**: `compat-matrix-check`, `a11y-perf-check`, `test-strategy-tdd`, `test-guided-qa`, `release-publish`
