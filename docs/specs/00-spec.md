# Especificação do Projeto — Alicerce

## 1. Propósito e Dor
- **Problema atual**: Vibe coding sem especificação gera retrabalho contínuo, gasto excessivo de tokens, código frágil, ausência de testes e riscos graves como vazamento de `.env`/chaves de API e incompatibilidade entre ambientes.
- **Objetivo da v2**: Entregar um scaffold reutilizável de **Spec-Driven Development (SDD)** compatível com os principais harnesses de IA, equipado com CLI determinística, interface web local (Studio), economia de tokens, Kanban com guardrails, Git worktrees e pipeline CI.

## 2. Público-Alvo e Critério de Sucesso
- **Usuários principais**: Desenvolvedores e criadores usando agentes de IA (Antigravity, Claude Code, Cursor, Codex, GitHub Copilot).
- **Critério de sucesso mensurável**: Novo projeto inicializado via `alicerce init` conta com Constituição, Steering, 20 skills sincronizadas, trava automática contra vazamento de segredos e `.gitignore` incompleto, checks multi-stack, Context Pack com budget, Compactador estilo RTK, Kanban v2 e Studio web local operacional.

## 3. Regras de Negócio e Escopo Negativo
### Regras Essenciais
- Constituição e especificação precedem código de aplicação.
- Checks locais determinísticos rodam sem depender de chamadas LLM (custo zero de tokens).
- Política de `.gitignore` obrigatória antes de qualquer commit ou push.

### Escopo Negativo (Explicitamente FORA desta versão)
- Sem backend multi-usuário hospedado em nuvem nem autenticação SaaS.
- Sem telemetria externa ou envio de código/segredos para servidores terceiros.
- Sem dependência de bibliotecas externas no núcleo Node.js para manter portabilidade imediata.

## 4. Requisitos e Prioridades (MoSCoW)

| ID | Requisito | Prioridade | Critério de Aceitação Verificável |
| :--- | :--- | :--- | :--- |
| REQ-01 | Contrato universal `AGENTS.md` + 20 skills `SKILL.md` multi-harness | MUST | `alicerce sync-harnesses --check` aprova as 20 skills e symlink `.claude/skills` |
| REQ-02 | CLI determinística multi-stack (secrets, gitignore, security, compat, tests) | MUST | `alicerce gate all` detecta stacks e bloqueia achados CRITICAL/HIGH |
| REQ-03 | Inicializador `alicerce init` com templates SDD e Git hooks | MUST | `alicerce init <dir>` gera estrutura completa sem sobrescrever código existente |
| REQ-04 | Alicerce Studio Web local (Planejador SDD, Kanban, Auditoria, Skills/Professor) | MUST | Endpoints REST e SPA carregam em `127.0.0.1` com headers seguros |
| REQ-05 | Workflow GitHub Actions CI (Core + Gitleaks/Semgrep/Trivy + Playwright) | MUST | Workflow válido com permissões mínimas `contents: read` |
| REQ-06 | SDD v2: Constituição, Steering, Features EARS, micro-specs `.sdd`, `spec analyze` e Evidence Ledger SHA-256 | MUST | `alicerce spec analyze` valida consistência e `alicerce ledger verify` valida hash-chain |
| REQ-07 | Kanban v2 com WIP Limits, Autonomy Gates (`XS..XL`), Git Worktrees isolados e ponte opcional GitHub Issues | MUST | Transições respeitam WIP/dependências/aprovação humana e worktrees rodam gate pre-push |
| REQ-08 | Economia de Tokens e Guardrails: Compactador estilo RTK, Context Pack com `--budget` e Command Safety Guard | MUST | `alicerce compact` reduz tokens de saída, grava economia no ledger e `guard` bloqueia comandos perigosos |

## 5. Visual, Stack e Requisitos Não-Funcionais (NFRs)
- **Identidade visual / UX**: Studio limpo, responsivo, tema escuro/claro, contraste WCAG 2.1 AA, zero etapa de build no frontend.
- **Plataformas e compatibilidade**: Node.js `>=22.0.0`, Linux/macOS/Windows; detecção multi-stack (JS/TS, Python, Go, Flutter, Rust, Web Estático, Docker).
- **Segurança**: `127.0.0.1` apenas no Studio, headers CSP/`X-Frame-Options: DENY`/`nosniff`, proteção contra path traversal, `spawnSync` com `shell: false`, zero `innerHTML` no frontend, Command Safety Guard e Evidence Ledger SHA-256.
- **Performance**: `pre-commit` executando em < 1s.
