# Guia 03 — Referência Completa da CLI (`alicerce`)

Todos os comandos abaixo podem ser executados como `alicerce <comando>` (após `npm link`) ou `node bin/alicerce.mjs <comando>`.

---

## 1. Flags Globais e Códigos de Saída

| Flag | Comportamento |
| :--- | :--- |
| `--cwd <dir>` | Executa o comando mirando outro diretório de projeto sem mudar sua pasta atual |
| `--json` | Emite saída estruturada em JSON (ideal para agentes, scripts e CI) |
| `-h`, `--help` | Exibe ajuda resumida |
| `-v`, `--version` | Exibe a versão instalada |

| Código de Saída | Significado |
| :--- | :--- |
| `0` | Sucesso / todos os gates aprovados |
| `1` | Falha de auditoria (`CRITICAL`/`HIGH`), teste falhando, gate reprovado ou comando bloqueado pelo Guard |
| `2` | Uso inválido (subcomando ausente ou flag incorreta) |
| `126` | Execução recusada pelo **Command Safety Guard** em `alicerce compact` |

---

## 2. Comandos de Bootstrap & Diagnóstico

### `alicerce init [dir] [--force] [--no-hooks] [--json]`
Inicializa o scaffold v2 em `dir` (padrão: diretório atual).
- Cria `.gitignore` adaptado às stacks detectadas, `.alicerceignore`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`, `.agents/skills/` (20 skills), symlink `.claude/skills`, `docs/constitution.md`, `docs/steering.md`, `docs/specs/00-spec.md`, templates de ADR/Threat Model/QA, `.github/workflows/quality-gates.yml` e `.alicerce/kanban.json`.
- Instala `.git/hooks/pre-commit` e `.git/hooks/pre-push` se houver `.git/` (omitir com `--no-hooks`).
- Arquivos já existentes são preservados salvo com `--force`.

### `alicerce doctor [--json]`
Verifica saúde completa do projeto: versão do Node.js, stacks detectadas, validade das 20 skills, sincronia de `.claude/skills`, cobertura do `.gitignore`, existência de `constitution.md`/`steering.md`, integridade SHA-256 do `ledger` e status dos Git hooks.

### `alicerce detect [--json]`
Detecta stacks (`node`, `typescript`, `python`, `go`, `flutter`, `rust`, `web-static`, `docker`) e ferramentas instaladas no `PATH` (`git`, `node`, `npm`, `pnpm`, `yarn`, `python3`, `pytest`, `ruff`, `pip-audit`, `go`, `govulncheck`, `eslint`, `tsc`, `semgrep`, `gitleaks`, `trivy`, `playwright`).

### `alicerce sync-harnesses [--check] [--json]`
- Sem `--check`: repara/cria `.claude/skills` (symlink relativo `../.agents/skills`, ou cópia espelhada se symlink não for suportado) e valida `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc` e todas as skills.
- Com `--check`: apenas valida sem modificar arquivos (retorna `1` se houver divergência).

---

## 3. Comandos de Auditoria & Quality Gates

### `alicerce check <tipo> [--staged] [--deep] [--json]`
Executa um verificador isoladamente:
- `secrets`: varre `.env`, chaves privadas, padrões curados e alta entropia. Com `--staged`, verifica apenas arquivos no stage do Git (`git diff --cached`).
- `gitignore`: verifica existência e regras obrigatórias por stack no `.gitignore` + audita arquivos rastreados via `git ls-files`.
- `security`: roda SAST estático local (JS/TS, Python, Go) + auditoria de dependências (`npm audit`, `pip-audit`, `govulncheck`). Com `--deep`, aciona `semgrep` se instalado.
- `compat`: verifica `engines`, lockfiles, paridade `.env.example` vs código, paths cross-OS, mistura CRLF/LF, HTML `lang`/`viewport` e contratos multi-harness.
- `tests`: executa `tsc --noEmit`, `eslint`, `npm test`, `ruff check`, `pytest`, `go vet`, `go test` conforme a stack detectada.

### `alicerce gate [pre-commit|pre-push|all] [--deep] [--json]`
Executa perfis combinados, salva o resultado em `.alicerce/reports/latest.json` e registra um evento no Evidence Ledger SHA-256:
- `pre-commit` (< 1s): `secrets --staged` + `gitignore`.
- `pre-push`: `secrets` + `gitignore` + `compat` + `tests`.
- `all` (padrão): `secrets` + `gitignore` + `security` + `compat` + `tests`.

---

## 4. Comandos SDD v2 & Contexto Enxuto

### `alicerce feature <new|list|verify> [slug] [--title "..."] [--dry-run] [--force] [--json]`
- `feature new <slug>`: cria `docs/specs/<slug>/{requirements.md, design.md, tasks.md}` com sintaxe EARS. Use `--dry-run` para pré-visualizar sem gravar.
- `feature list`: lista todas as features por pasta com contagem de critérios EARS e progresso das checkboxes.
- `feature verify <slug>`: valida presença dos 3 arquivos, critérios EARS, ausência de `[NEEDS CLARIFICATION]`/`TBD` e grava hashes SHA-256 dos arquivos no Evidence Ledger.

### `alicerce sdd new <caminho> [--force]`
Cria uma micro-spec `.sdd` co-localizada:
- Para arquivo (ex.: `core/gates.mjs`) → cria `core/gates.sdd`.
- Para diretório (ex.: `src/auth`) → cria `src/auth/module.sdd`.

### `alicerce context [caminho] [--feature <slug>] [--budget 4000] [--print] [--json]`
Resolve a cadeia mínima de contexto (`constitution.md` → `steering.md` → `.sdd` ancestrais + local → feature → tarefas ativas) e estima os tokens frente ao `--budget`.
- Use `--print` para imprimir o pacote completo pronto para copiar para um agente.

### `alicerce spec analyze [--json]`
Analisa consistência cruzada entre `docs/specs/00-spec.md`, `docs/specs/*/requirements.md` e `.alicerce/kanban.json` (detectando ambiguidades abertas, falta de EARS, `MUST` sem tarefa e `REQ-xx` órfãos).

---

## 5. Comandos de Kanban v2, Worktrees & GitHub Sync

### `alicerce kanban <subcomando>`
- `kanban list [--json]`: exibe as 6 colunas (`backlog`, `spec`, `in_progress`, `verify`, `human_review`, `done`) com contadores WIP e tamanhos.
- `kanban stats`: retorna JSON com totais, percentual concluído, limites WIP e cards aguardando revisão humana.
- `kanban add --title "..." [--description "..."] [--column backlog] [--priority medium] [--size s] [--req REQ-01] [--blocked-by TASK-001] [--force]`
- `kanban move <ID> <coluna> [--force]`: aplica WIP Limits, bloqueio por `blockedBy` e Autonomy Gate (`M/L/XL` exige aprovação antes de `done`).
- `kanban approve <ID> [--reviewer nome] [--done]`: aprova tarefa em revisão humana (e opcionalmente já move para `done` com `--done`).
- `kanban escalate <ID> [--reason "..."]`: escala tarefa para `human_review` com estado `mid_dev_escalated`.
- `kanban sync-github [--dry-run] [--push|--pull]`: sincroniza `.alicerce/kanban.json` com GitHub Issues via `gh` CLI (sempre rode `--dry-run` antes).

### `alicerce worktree <start|list|finish|clean> [TASK-ID]`
- `worktree start <TASK-ID> [--base HEAD]`: cria branch `task/<id>` e worktree isolado em `../.alicerce-worktrees/`, vinculando ao card.
- `worktree list`: lista os worktrees ativos no repositório.
- `worktree finish <TASK-ID> [--remove] [--skip-gate]`: exige working tree limpo no worktree, executa `gate pre-push` dentro dele e, se aprovado, finaliza (removendo a pasta com `--remove`) e registra no ledger.
- `worktree clean`: executa `git worktree prune`.

---

## 6. Economia de Tokens, Guardrails & Studio

### `alicerce compact [--max-lines 40] [--json] -- <comando> [args...]`
Avalia o comando no **Command Safety Guard**, executa e compacta a saída removendo códigos ANSI, duplicatas e linhas verbosas de testes/git, exibindo e registrando a economia estimada de tokens no Ledger.
> **Importante:** sempre separe as flags do Alicerce do comando alvo usando `--`:
> ```bash
> alicerce compact --max-lines 25 -- node --test tests/*.test.mjs
> ```

### `alicerce guard "<comando>" [--json]`
Avalia um comando shell contra as regras de segurança sem executá-lo (`ALLOW`, `WARN` ou `BLOCK`).

### `alicerce ledger [list|verify|stats] [--limit 25] [--json]`
- `ledger list`: mostra os registros recentes em `.alicerce/ledger.jsonl`.
- `ledger verify`: recalcula todos os hashes `prevHash` e `entryHash` SHA-256 confirmando que não houve adulteração e somando os tokens economizados.
- `ledger stats`: retorna o JSON de integridade e métricas.

### `alicerce studio [--port 4173] [--host 127.0.0.1]`
Inicia o servidor web local do **Alicerce Studio v2** (também configurável via `ALICERCE_PORT` e `ALICERCE_HOST` documentados em `.env.example`).
