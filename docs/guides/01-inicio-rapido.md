# Guia 01 — Início Rápido e Instalação

Este guia mostra como instalar e começar a usar o **Alicerce v2.0** em projetos novos (**greenfield**) ou projetos já em andamento (**brownfield**).

---

## 1. Pré-requisitos

### Obrigatórios
- **Node.js `>= 22.0.0`** (verifique com `node -v`)
- **Git** (verifique com `git --version`)

### Opcionais (detectados automaticamente conforme a stack)
| Ferramenta | Quando o Alicerce utiliza |
| :--- | :--- |
| `npm`, `pnpm`, `yarn`, `tsc`, `eslint` | Projetos Node.js / TypeScript |
| `python3`, `ruff`, `pytest`, `pip-audit` | Projetos Python |
| `go`, `govulncheck` | Projetos Go |
| `gh` (GitHub CLI) | Ponte opcional `alicerce kanban sync-github` |
| `semgrep` | Análise SAST profunda local com `--deep` |
| `gitleaks`, `trivy`, `playwright` | Pipeline completo no GitHub Actions CI |

> **Zero dependências externas:** o núcleo do Alicerce (`bin/`, `core/`, `studio/`) usa apenas módulos nativos do Node.js 22. Não há `node_modules` nem instalação pesada.

---

## 2. Três Formas de Começar

### Opção A — Usar como Template no GitHub (Recomendado para projetos novos)
1. Acesse o repositório `BartolomeuAguiar/alicerce` no GitHub.
2. Clique em **Use this template → Create a new repository**.
3. Clone o novo repositório na sua máquina:
   ```bash
   git clone https://github.com/SEU_USUARIO/meu-projeto.git
   cd meu-projeto
   ```
4. Instale os Git hooks locais:
   ```bash
   cp templates/hooks/pre-commit .git/hooks/pre-commit
   cp templates/hooks/pre-push .git/hooks/pre-push
   chmod +x .git/hooks/pre-commit .git/hooks/pre-push
   ```
5. Valide o ambiente:
   ```bash
   node bin/alicerce.mjs doctor
   ```

### Opção B — Instalação Global via `npm link` (Recomendado para aplicar em vários projetos)
Clone o Alicerce uma única vez e registre o comando `alicerce` globalmente no seu `PATH`:

```bash
git clone https://github.com/BartolomeuAguiar/alicerce.git ~/alicerce
cd ~/alicerce
npm link
```

A partir de agora, você pode rodar `alicerce init .`, `alicerce studio`, `alicerce gate all`, etc. dentro de **qualquer pasta**.

### Opção C — Execução Direta sem Instalar
Se não quiser usar `npm link`, execute diretamente apontando para `bin/alicerce.mjs`:

```bash
cd /caminho/do/seu-projeto
node /caminho/do/alicerce/bin/alicerce.mjs init .
```

---

## 3. Aplicando o Alicerce em Projetos Novos vs Existentes

### Projeto Novo (Greenfield)
```bash
mkdir meu-app && cd meu-app
git init -b main
alicerce init .
```

### Projeto Existente (Brownfield)
```bash
cd /caminho/do/meu-projeto-existente
alicerce init .
```

**Comportamento seguro de sobrescrita:**
- O comando `alicerce init` **nunca sobrescreve** arquivos já existentes (como seu `.gitignore`, `AGENTS.md`, `CLAUDE.md` ou docs antigos) a menos que você passe explicitamente `--force`.
- Ele detecta automaticamente suas stacks (`node`, `typescript`, `python`, `go`, `flutter`, `rust`, `web-static`, `docker`) e gera um `.gitignore` adaptado caso ainda não exista.
- Se a pasta já tiver `.git/`, instala automaticamente os hooks `.git/hooks/pre-commit` e `.git/hooks/pre-push` (use `--no-hooks` se quiser pular).

---

## 4. Mapa da Estrutura Criada pelo `alicerce init`

```text
seu-projeto/
├── AGENTS.md                         # Contrato universal para todos os agentes de IA
├── CLAUDE.md                         # Bridge @AGENTS.md para Claude Code
├── .gitignore                        # Cobertura multi-stack + bloqueio de segredos e ledger
├── .alicerceignore                   # Exceções explícitas de varredura (ex.: fixtures)
├── .cursor/
│   └── rules/
│       └── 00-sdd-workflow.mdc       # Regra file-scoped para o Cursor
├── .agents/
│   └── skills/                       # 20 skills portáteis (SKILL.md)
├── .claude/
│   └── skills -> ../.agents/skills   # Symlink (ou cópia sincronizada) para Claude Code
├── .github/
│   └── workflows/
│       └── quality-gates.yml         # Pipeline CI (Core + Gitleaks/Semgrep/Trivy + Playwright)
├── .alicerce/
│   └── kanban.json                   # Quadro Kanban v2 (6 colunas, WIP limits, tamanhos)
└── docs/
    ├── constitution.md               # Princípios inegociáveis do projeto
    ├── steering.md                   # Convenções técnicas de stack, pastas e testes
    ├── specs/
    │   └── 00-spec.md                # Especificação principal (5 blocos SDD)
    ├── adr/
    │   └── 0000-template.md          # Modelo de Architecture Decision Record
    ├── security/
    │   └── threat-model.md           # Matriz de riscos STRIDE-lite
    └── qa/
        └── guided-qa.md              # Roteiro de testes guiados
```

---

## 5. Checklist de Validação Inicial (4 Comandos)

Depois do `init`, execute em sequência:

```bash
alicerce doctor                  # Confirma Node >=22, 20/20 skills, .gitignore e hooks
alicerce sync-harnesses --check  # Garante sincronia entre .agents/skills e .claude/skills
alicerce gate all                # Roda os 5 checks (secrets, gitignore, security, compat, tests)
alicerce studio                  # Sobe a interface web local em http://127.0.0.1:4173
```

Se todos retornarem **PASS**, o ambiente está pronto para iniciar a fase de especificação no **[Guia 02 — Fluxo SDD Completo](./02-fluxo-sdd-completo.md)**.
