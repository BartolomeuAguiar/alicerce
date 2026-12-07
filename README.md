# Alicerce v2.0 — Scaffold Multi-Harness para Vibe Coding Sólido

> **Spec-Driven Development (SDD v2)** + **Análise Determinística (Segurança, Compatibilidade e Testes)** + **Kanban com Guardrails & Worktrees** + **Economia de Tokens**.

Construído em **Node.js 22+ ESM puro (zero dependências externas)**, o **Alicerce v2.0** une o método **Vibe Coding Sensato / Urdume** com mecanismos nativos inspirados em **GitHub Spec Kit**, **Specly**, **SpecDD**, **BenPerel-github-kanban-agents**, **AgentFlow** e **Cheasee-Pi** — tudo em uma única CLI, um único contrato [`AGENTS.md`](./AGENTS.md) e **20 skills portáteis**.

```mermaid
flowchart LR
    Boot["1. Init & Doctor"] --> Spec["2. Constituição, Steering & Specs EARS"]
    Spec --> Analyze["3. Clarify & Spec Analyze"]
    Analyze --> Arch["4. Arquitetura, Threat Model & Kanban"]
    Arch --> Code["5. Context Pack + Worktree + Implementação"]
    Code --> Gate["6. Compact + Gate All + Human Review"]
    Gate --> Pub["7. Ledger SHA-256 & Release"]
```

---

## Início Rápido em 3 Comandos

```bash
# 1. Instale globalmente uma única vez (ou execute direto com node bin/alicerce.mjs)
git clone https://github.com/BartolomeuAguiar/alicerce.git ~/alicerce
cd ~/alicerce && npm link

# 2. Inicialize dentro de qualquer projeto novo ou existente
cd /caminho/do/seu-projeto
alicerce init .

# 3. Valide o ambiente e abra o Alicerce Studio no navegador
alicerce doctor
alicerce studio
```

---

## Documentação Detalhada (Guias de Uso)

| Guia | O Que Você Vai Encontrar |
| :--- | :--- |
| **[01 — Início Rápido e Instalação](./docs/guides/01-inicio-rapido.md)** | Pré-requisitos, uso via GitHub Template, `npm link` ou direto, comportamento em projetos novos vs existentes e estrutura criada. |
| **[02 — Fluxo SDD Completo](./docs/guides/02-fluxo-sdd-completo.md)** | Tutorial passo a passo completo (Constituição, Steering, 5 Blocos, Features EARS, `spec analyze`, Design Handoff, `.sdd`, `sdd-bugfix`, `/helpchat` e QA guiado). |
| **[03 — Referência Completa da CLI](./docs/guides/03-referencia-cli.md)** | Todos os comandos, subcomandos, flags globais, separador `--` do `compact` e códigos de saída. |
| **[04 — Multi-Harness e 20 Skills](./docs/guides/04-multi-harness-e-skills.md)** | Uso no Antigravity, Claude Code, Cursor, Codex e Copilot, catálogo completo das 20 skills com prompts e criação de novas skills. |
| **[05 — Segurança, Compatibilidade, Testes e CI](./docs/guides/05-seguranca-compatibilidade-testes.md)** | Scanner de segredos, `.gitignore`, SAST local + `--deep`, matriz de compatibilidade, `guard`, Ledger SHA-256, Git Hooks e GitHub Actions. |
| **[06 — Kanban v2, Worktrees, Tokens e Studio](./docs/guides/06-kanban-worktrees-tokens-e-studio.md)** | WIP Limits, Autonomy Gates (`XS..XL`), Git Worktrees, ponte GitHub Issues, economia de tokens, manual do Studio Web e Troubleshooting/FAQ. |

---

## Cheatsheet de Comandos do Dia a Dia

```bash
# Diagnóstico e Harnesses
alicerce doctor                           # Saúde do ambiente, skills, .gitignore e ledger
alicerce sync-harnesses --check           # Verifica AGENTS.md, CLAUDE.md, Cursor e 20 skills

# SDD v2 & Contexto Enxuto
alicerce feature new minha-feature        # Cria pacote EARS (requirements, design, tasks)
alicerce sdd new src/meu-modulo.js        # Cria micro-spec .sdd co-localizada
alicerce context src/meu-modulo.js        # Calcula e monta context pack dentro do --budget
alicerce spec analyze                     # Valida rastreabilidade REQ-xx e ambiguidades

# Kanban v2, Worktrees & GitHub
alicerce kanban list                      # Visualiza as 6 colunas com WIP e tamanhos
alicerce kanban approve TASK-004 --done   # Aprovação humana obrigatória para M/L/XL
alicerce worktree start TASK-004          # Isola desenvolvimento em Git worktree próprio
alicerce kanban sync-github --dry-run     # Simula sincronização opcional com GitHub Issues

# Economia de Tokens & Quality Gates
alicerce compact -- npm test              # Roda testes reduzindo 60-90% de saída verbosa
alicerce guard "rm -rf /"                 # Testa bloqueio do Command Safety Guard
alicerce gate all                         # Segredos + .gitignore + Segurança + Compat + Testes
alicerce ledger verify                    # Audita integridade da hash-chain SHA-256
alicerce studio --port 4173               # Interface Web local em http://127.0.0.1:4173
```

---

## Documentos Vivos deste Repositório (Dogfooding)
- [Constituição do Alicerce](./docs/constitution.md) · [Steering Guide](./docs/steering.md)
- [Especificação Principal (`00-spec.md`)](./docs/specs/00-spec.md) · [ADR-0001](./docs/adr/0001-zero-dep-core-and-multi-harness.md) · [Threat Model](./docs/security/threat-model.md)
