# AGENTS.md — Contrato Universal do Projeto (Alicerce / Vibe Coding Sólido)

Este repositório usa **Spec-Driven Development (SDD)** com travas determinísticas de segurança, compatibilidade e testes. Todos os agentes (Antigravity, Claude Code, Cursor, Codex, Copilot) devem seguir este contrato.

## Regras Inegociáveis

1. **Spec antes de código**: não crie ou altere código de aplicação sem especificação aprovada em `docs/specs/00-spec.md` e tarefa correspondente no Kanban (`.alicerce/kanban.json`).
2. **Respeite o Escopo Negativo**: nunca implemente funcionalidades listadas fora do escopo ou invente requisitos não solicitados.
3. **1 Tarefa Atômica por vez**: trabalhe uma tarefa do Kanban por ciclo, vinculando código e testes aos IDs de requisito (`REQ-xx`).
4. **Segredos e `.env` proibidos**: nunca leia, imprima, exponha em logs ou versione `.env`, chaves privadas (`*.pem`, `*.key`) ou credenciais reais. Use apenas `.env.example` com placeholders.
5. **Proibido burlar Quality Gates**: nunca desabilite testes, linters, hooks ou regras de segurança para fazer um check passar.
6. **Política `.gitignore`**: mantenha `.gitignore` atualizado e audite `git status` / `git ls-files` antes de qualquer commit ou push.

## Comandos Verificáveis

```bash
npm test                               # Suíte de testes automatizados (node --test)
node bin/alicerce.mjs doctor           # Diagnóstico de ambiente, stacks e harnesses
node bin/alicerce.mjs gate pre-commit  # Trava rápida (segredos + .gitignore)
node bin/alicerce.mjs gate all         # Gate completo (segredos, segurança, compatibilidade, testes)
node bin/alicerce.mjs sync-harnesses   # Valida e sincroniza .agents/skills e .claude/skills
node bin/alicerce.mjs studio           # Sobe o Alicerce Studio em http://127.0.0.1:4173
```

## Fluxo SDD em 5 Fases

1. **Bootstrap (`project-init`)**: validar ambiente, `.gitignore`, hooks e harnesses.
2. **Especificação (`sdd-interview`)**: preencher os 5 blocos em `docs/specs/00-spec.md`.
3. **Arquitetura & Threat Model (`sdd-architecture`)**: definir ADRs, contratos, Threat Model e popular `.alicerce/kanban.json`.
4. **Design Handoff (`sdd-design-handoff`)**: estruturar prompts/tokens visuais e checklist WCAG em `docs/design/`.
5. **Implementação & QA (`sdd-implement` → `test-guided-qa` → `release-publish`)**: TDD, verificação de segurança/compatibilidade, QA guiado e publicação segura.

## Índice de Skills (`.agents/skills/`)

- **Bootstrap & Mentoria**: `project-init`, `harness-sync`, `teacher-mentor` (`/helpchat` somente-leitura)
- **SDD & Design**: `sdd-interview`, `sdd-architecture`, `sdd-design-handoff`, `sdd-implement`
- **Segurança**: `sec-secrets-gitignore`, `sec-owasp-audit`, `sec-deps-supply-chain`, `sec-pre-release-gate`
- **Compatibilidade**: `compat-matrix-check`, `a11y-perf-check`
- **Testes & Release**: `test-strategy-tdd`, `test-guided-qa`, `release-publish`
