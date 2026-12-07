# Guia 04 — Uso Multi-Harness e Catálogo das 20 Skills

O **Alicerce** foi projetado para funcionar de forma idêntica em múltiplos agentes/IDEs de IA usando um **único contrato raiz (`AGENTS.md`)** e **uma única pasta canônica de skills (`.agents/skills/`)**.

---

## 1. Arquitetura Portátil Sem Duplicação

| Arquivo / Pasta | Papel | Quem Lê Nativamente |
| :--- | :--- | :--- |
| `AGENTS.md` | Contrato universal enxuto (< 100 linhas) | Antigravity, Cursor, Codex, Copilot, Claude Code (v2.1.277+) |
| `CLAUDE.md` | Bridge curta importando `@AGENTS.md` | Claude Code (todas as versões) |
| `.cursor/rules/00-sdd-workflow.mdc` | Regra file-scoped ativa ao editar código | Cursor |
| `.agents/skills/<nome>/SKILL.md` | Fonte canônica das 20 skills (padrão Agent Skills) | Antigravity, Codex, Cursor, Copilot, OpenCode |
| `.claude/skills` | Symlink relativo `../.agents/skills` (ou espelho via `sync-harnesses`) | Claude Code |

> **Trocar de IDE sem perder ritmo:** se seus créditos ou limites acabarem em um agente (ex.: Cursor ou Claude Code), basta abrir a mesma pasta em outro harness (ex.: Antigravity ou Codex) — a spec, o Kanban, o Evidence Ledger e todas as 20 skills continuam intactos.

---

## 2. Como Usar em Cada Harness

- **Google Antigravity**: lê `AGENTS.md` e `.agents/skills/*/SKILL.md` automaticamente. Peça no chat *"Siga a skill sdd-interview"* ou cole o prompt gerado pelo Studio.
- **Claude Code**: lê `CLAUDE.md` (`@AGENTS.md`) e `.claude/skills/` automaticamente (via symlink para `.agents/skills/`). Invoque com `/sdd-interview` ou mencionando o nome da skill.
- **Cursor**: lê `AGENTS.md`, aplica `.cursor/rules/00-sdd-workflow.mdc` quando você edita código em `core/`, `src/`, `tests/` e carrega skills sob demanda de `.agents/skills/`.
- **OpenAI Codex / CLI**: lê `AGENTS.md` e escaneia `.agents/skills/` da pasta atual até a raiz do repositório.
- **GitHub Copilot**: lê `AGENTS.md` e `.agents/skills/` no workspace/Coding Agent.

---

## 3. Catálogo Completo das 20 Skills

### Grupo A — Bootstrap, Mentoria e Orquestração
| Skill | Quando Usar | Exemplo de Prompt Curto |
| :--- | :--- | :--- |
| `project-init` | Ao iniciar ou padronizar um repositório | *"Ative `project-init` neste diretório e rode o diagnóstico."* |
| `harness-sync` | Após editar/criar skills ou trocar de IDE | *"Execute `harness-sync` e verifique consistência multi-harness."* |
| `teacher-mentor` | Dúvidas didáticas sobre o código (`/helpchat`, somente-leitura) | *"Ative `teacher-mentor` (somente-leitura) e explique `core/gates.mjs`."* |
| `subagent-orchestrator` | Tarefas grandes com worktrees, WIP e economia de tokens | *"Use `subagent-orchestrator` para conduzir a `TASK-004` em worktree isolado."* |

### Grupo B — SDD, Clarificação, Design e Implementação
| Skill | Quando Usar | Exemplo de Prompt Curto |
| :--- | :--- | :--- |
| `sdd-interview` | Preencher os 5 blocos em `docs/specs/00-spec.md` | *"Conduza `sdd-interview` para especificar minha nova ideia."* |
| `sdd-clarify` | Resolver `[NEEDS CLARIFICATION]` e refinar critérios EARS | *"Rode `sdd-clarify` para zerar ambiguidades em `docs/specs/`."* |
| `sdd-architecture` | Definir arquitetura KISS, ADRs, Threat Model e Kanban | *"Aplique `sdd-architecture` a partir da spec aprovada."* |
| `sdd-design-handoff` | Gerar tokens WCAG, breakpoints e prompts p/ Google Stitch | *"Execute `sdd-design-handoff` para as telas da v1."* |
| `sdd-implement` | Implementar **1 tarefa atômica** do Kanban com testes | *"Siga `sdd-implement` para a próxima tarefa prioritária do Kanban."* |
| `sdd-bugfix` | Corrigir defeitos com teste Red → Green → Regressão | *"Use `sdd-bugfix` para investigar e corrigir o bug X."* |

### Grupo C — Segurança e Code Review
| Skill | Quando Usar | Exemplo de Prompt Curto |
| :--- | :--- | :--- |
| `sec-secrets-gitignore` | Auditar `.env`, chaves e regras do `.gitignore` | *"Rode `sec-secrets-gitignore` antes de commitar."* |
| `sec-owasp-audit` | Revisão OWASP Top 10 / ASVS em fluxos críticos | *"Execute `sec-owasp-audit` na API recém-criada."* |
| `sec-deps-supply-chain` | Auditar dependências, lockfiles e Actions do CI | *"Aplique `sec-deps-supply-chain` após adicionar pacotes."* |
| `sec-pre-release-gate` | Consolidar readiness de segurança pré-deploy | *"Gere o parecer com `sec-pre-release-gate`."* |
| `code-review-simplify` | Revisão independente, KISS e Autonomy Gate (`M/L/XL`) | *"Revise o diff atual seguindo `code-review-simplify`."* |

### Grupo D — Compatibilidade, Acessibilidade, Testes e Release
| Skill | Quando Usar | Exemplo de Prompt Curto |
| :--- | :--- | :--- |
| `compat-matrix-check` | Checar runtimes, lockfiles, `.env.example` e cross-OS | *"Rode `compat-matrix-check` e corrija divergências."* |
| `a11y-perf-check` | Auditar WCAG 2.1 AA e regressões de performance web | *"Aplique `a11y-perf-check` nas páginas do frontend."* |
| `test-strategy-tdd` | Mapear `REQ-xx` para testes unitários e de integração | *"Use `test-strategy-tdd` para cobrir `REQ-01` e `REQ-02`."* |
| `test-guided-qa` | Gerar e executar roteiro passo a passo em `docs/qa/` | *"Conduza `test-guided-qa` para validar a entrega."* |
| `release-publish` | Verificação final pré-push/release e notas de entrega | *"Execute o checklist `release-publish` antes de publicar."* |

---

## 4. Como Criar Novas Skills Customizadas

1. Crie uma pasta em `.agents/skills/<nome-em-kebab-case>/SKILL.md`.
2. Respeite as regras validadas automaticamente por `alicerce sync-harnesses --check`:
   - Frontmatter YAML obrigatório com `name` **idêntico** ao nome da pasta (apenas minúsculas, números e hífens).
   - Campo `description` claro indicando o que a skill faz e quando o agente deve ativá-la.
   - Corpo enxuto (< 180 linhas) com passos objetivos e comandos verificáveis.
3. Sincronize com os demais harnesses:
   ```bash
   alicerce sync-harnesses --check
   ```
   *(Como `.claude/skills` aponta para `../.agents/skills`, em Linux/macOS a skill já aparece no Claude Code na hora; no Windows sem symlink, rode `alicerce sync-harnesses` sem `--check` para atualizar a cópia espelhada.)*
