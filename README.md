# Alicerce v2.0 — Scaffold Multi-Harness para Vibe Coding Sólido

> **Spec-Driven Development (SDD v2)** + **Análise Determinística (Segurança, Compatibilidade e Testes)** + **Kanban com Guardrails & Worktrees** + **Economia de Tokens**.

Construído em **Node.js 22+ ESM puro (zero dependências externas)**, o **Alicerce v2.0** reúne os conceitos do método **Vibe Coding Sensato / Urdume** com o melhor de **GitHub Spec Kit**, **Specly**, **SpecDD**, **BenPerel-github-kanban-agents**, **AgentFlow** e **Cheasee-Pi** em uma única CLI, um único contrato `AGENTS.md` e **20 skills portáteis**.

## O Que o Alicerce v2.0 Entrega

1. **Camada Multi-Harness (`AGENTS.md` + `CLAUDE.md` + `.cursor/rules/` + 20 Skills)**:
   - Skills canônicas em `.agents/skills/` espelhadas via symlink em `.claude/skills` para **Antigravity, Claude Code, Cursor, Codex e Copilot**.
   - **Bootstrap & Orquestração**: `project-init`, `harness-sync`, `teacher-mentor` (`/helpchat` somente-leitura), `subagent-orchestrator`.
   - **SDD, Clarificação & Design**: `sdd-interview`, `sdd-clarify`, `sdd-architecture`, `sdd-design-handoff`, `sdd-implement`, `sdd-bugfix`.
   - **Segurança & Revisão**: `sec-secrets-gitignore`, `sec-owasp-audit`, `sec-deps-supply-chain`, `sec-pre-release-gate`, `code-review-simplify`.
   - **Compatibilidade, Testes & Release**: `compat-matrix-check`, `a11y-perf-check`, `test-strategy-tdd`, `test-guided-qa`, `release-publish`.
2. **SDD v2 (Spec Kit + Specly + SpecDD)**:
   - `docs/constitution.md` (princípios inegociáveis) e `docs/steering.md` (direcionamento técnico).
   - Pacotes por feature em `docs/specs/<slug>/` (`requirements.md` em sintaxe **EARS**, `design.md`, `tasks.md`).
   - Micro-specs co-localizadas (`.sdd`) com herança por diretório e **Context Pack com `--budget` de tokens**.
   - `alicerce spec analyze` para rastreabilidade cruzada `REQ-xx ↔ Kanban` e caça-ambiguidades (`[NEEDS CLARIFICATION]`).
   - **Evidence Ledger SHA-256** append-only em `.alicerce/ledger.jsonl`.
3. **Kanban v2, Worktrees & Ponte GitHub (BenPerel + AgentFlow)**:
   - 6 colunas (`backlog → spec → in_progress → verify → human_review → done`).
   - **Hard WIP Limits**, bloqueio por `blockedBy` e **Autonomy Gates por tamanho (`XS/S` auto vs `M/L/XL` → `human_review` obrigatório)**.
   - **Git Worktrees isolados** por tarefa (`alicerce worktree start/finish`) com validação `pre-push` automática.
   - Ponte opcional offline-first com GitHub Issues (`alicerce kanban sync-github`).
4. **Economia de Tokens & Guardrails (Cheasee-Pi)**:
   - Compactador de saída estilo **RTK** (`alicerce compact -- <comando>`) reduzindo 60–90% de saída verbosa de testes/git e registrando economia no Ledger.
   - **Command Safety Guard** (`ALLOW` / `WARN` / `BLOCK`) impedindo comandos destrutivos ou leitura de `.env`/chaves SSH.
5. **Auditoria Multi-Stack & Defesa em Profundidade**:
   - Detecção automática (`Node/TS`, `Python`, `Go`, `Flutter`, `Rust`, `Web Estático`, `Docker`), scanner de segredos, auditoria de `.gitignore`, SAST local, matriz de compatibilidade, testes unificados, Git hooks e GitHub Actions CI (`Core` + `Gitleaks` + `Semgrep` + `Trivy` + `Playwright`).
6. **Alicerce Studio v2**: interface web local (`127.0.0.1:4173`) com Planejador SDD, Features EARS, Context Pack, Kanban de 6 colunas, Central de Auditoria, Evidence Ledger e Command Guard.

## Principais Comandos

```bash
# Bootstrap e Diagnóstico
alicerce init [dir] [--force] [--no-hooks]
alicerce doctor [--json]
alicerce detect [--json]
alicerce sync-harnesses [--check]

# SDD v2 & Contexto Enxuto
alicerce feature <new|list|verify> [slug] [--dry-run]
alicerce sdd new <caminho>
alicerce context [caminho] [--feature slug] [--budget 4000]
alicerce spec analyze [--json]

# Kanban v2, Worktrees & GitHub Sync
alicerce kanban <list|stats|add|move|approve|escalate|sync-github>
alicerce worktree <start|list|finish|clean> [TASK-ID] [--remove]

# Economia de Tokens, Segurança & Quality Gates
alicerce compact [--max-lines 40] -- <comando> [args...]
alicerce guard "<comando>"
alicerce ledger [list|verify|stats]
alicerce check <secrets|gitignore|security|compat|tests>
alicerce gate [pre-commit|pre-push|all] [--deep]
alicerce studio [--port 4173]
```
