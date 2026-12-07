# Alicerce — Scaffold Multi-Harness para Vibe Coding Sólido

> Spec-Driven Development (SDD) + Análise Estruturada + Travas Determinísticas de Segurança, Compatibilidade, Testes e Governança.

Inspirado no método **Vibe Coding Sensato** (apresentado no vídeo *Por que o Vibe Coding comum FALHA* / Urdume), o **Alicerce** une especificações claras antes do código com verificações determinísticas a custo zero de tokens e **16 skills portáteis** compatíveis com **Google Antigravity, Claude Code, Cursor, OpenAI Codex e GitHub Copilot**.

## O Que o Alicerce Entrega

1. **Contrato Multi-Harness (`AGENTS.md` + `CLAUDE.md` + `.cursor/rules/`)**: evita que agentes inventem arquitetura, violem o escopo negativo ou desperdicem tokens.
2. **16 Skills Portáteis (`.agents/skills/` + symlink `.claude/skills`)**:
   - **Bootstrap & Mentoria**: `project-init`, `harness-sync`, `teacher-mentor` (`/helpchat` somente-leitura).
   - **SDD & Design**: `sdd-interview` (5 blocos), `sdd-architecture` (KISS + ADR + Threat Model), `sdd-design-handoff`, `sdd-implement`.
   - **Segurança**: `sec-secrets-gitignore`, `sec-owasp-audit`, `sec-deps-supply-chain`, `sec-pre-release-gate`.
   - **Compatibilidade**: `compat-matrix-check`, `a11y-perf-check`.
   - **Testes & Release**: `test-strategy-tdd`, `test-guided-qa`, `release-publish`.
3. **Engine CLI Determinística (`node bin/alicerce.mjs`, zero dependências externas)**:
   - Detecção automática multi-stack (`Node/TS`, `Python`, `Go`, `Flutter`, `Rust`, `Web Estático`, `Docker`).
   - Scanner de segredos (regex curadas + entropia + trava de `.env`/chaves).
   - Auditoria obrigatória de `.gitignore` e arquivos rastreados (`git ls-files`).
   - Análise estática local de segurança (JS/TS, Python, Go) + audit de dependências + `--deep` com Semgrep.
   - Matriz de compatibilidade (runtimes, lockfiles, paridade `.env.example`, paths cross-OS, HTML `lang`/`viewport` e integridade multi-harness).
   - Execução unificada de lint, typecheck e testes.
4. **Alicerce Studio (Interface Web Local)**: Planejador SDD dos 5 blocos, Painel Kanban sincronizado com `.alicerce/kanban.json`, Central de Auditoria em tempo real e Catálogo de Skills + Agente Professor.
5. **Defesa em Profundidade**: Git hooks (`pre-commit`, `pre-push`) + workflow GitHub Actions (`core-gates`, `Gitleaks`, `Semgrep`, `Trivy`, `Playwright`).

## Pré-requisitos

- **Node.js `>= 22.0.0`**
- **Git**

## Como Usar em Qualquer Novo Projeto

```bash
# 1. Crie ou entre no diretório do novo projeto
mkdir meu-app && cd meu-app
git init -b main

# 2. Inicialize o scaffold Alicerce (ajuste o caminho se ainda não estiver instalado globalmente)
node /caminho/para/alicerce/bin/alicerce.mjs init .

# Ou instale globalmente uma única vez a partir da pasta do Alicerce:
# npm link
# alicerce init .
```

## Principais Comandos

```bash
alicerce doctor                     # Diagnostica ambiente, stacks, .gitignore e harnesses
alicerce detect                     # Lista stacks detectadas e ferramentas instaladas
alicerce check secrets [--staged]   # Varre segredos e arquivos sensíveis
alicerce check gitignore            # Valida cobertura do .gitignore e git ls-files
alicerce check security [--deep]    # SAST local + audit de deps (+ Semgrep opcional)
alicerce check compat               # Runtimes, lockfiles, .env.example, cross-OS, harnesses
alicerce check tests                # Lint, typecheck e testes da stack detectada
alicerce gate pre-commit            # Trava rápida (< 1s): segredos em stage + .gitignore
alicerce gate pre-push              # Segredos + .gitignore + compatibilidade + testes
alicerce gate all                   # Bateria completa + relatório em .alicerce/reports/latest.json
alicerce sync-harnesses [--check]   # Sincroniza/valida .agents/skills e .claude/skills
alicerce kanban <list|add|move>     # Gerencia tarefas do Kanban SDD
alicerce studio [--port 4173]       # Abre o Alicerce Studio em http://127.0.0.1:4173
```

## Fluxo Recomendado de Trabalho (Vibe Coding Sólido)

1. **`alicerce init .`** no repositório novo (ou existente).
2. **`alicerce studio`** → preencha os **5 blocos SDD** no Planejador e salve em `docs/specs/00-spec.md`.
3. Use **`sdd-architecture`** para gerar o ADR inicial, o Threat Model e os cards no Kanban.
4. Se houver interface gráfica, rode **`sdd-design-handoff`** antes de escrever UI.
5. Implemente **1 card do Kanban por vez** com **`sdd-implement`** e testes automatizados.
6. Use **`teacher-mentor`** (`/helpchat`) sempre que quiser entender qualquer trecho de código sem alterar arquivos.
7. Valide com **`test-guided-qa`** e **`alicerce gate all`** antes de publicar.
