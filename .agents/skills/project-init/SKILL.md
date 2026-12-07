---
name: project-init
description: Ativa e inicializa um projeto no fluxo Alicerce SDD (equivale ao /project): diagnostica ambiente, cria estrutura SDD, audita .gitignore, sincroniza harnesses e instala Git hooks.
---

# Bootstrap do Projeto (`/project`)

Use esta skill ao iniciar um novo projeto ou aplicar o scaffold Alicerce em um repositório existente.

## Passos

1. **Diagnosticar ambiente e stacks**:
   ```bash
   alicerce doctor
   ```
   (Se o CLI ainda não estiver no `PATH`, use `node bin/alicerce.mjs doctor` ou instale o scaffold com `alicerce init .`.)
2. **Inicializar estrutura SDD e governança**:
   ```bash
   alicerce init .
   ```
   Verifique se foram preservados os arquivos existentes do projeto e criados: `.gitignore`, `.alicerceignore`, `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`, `.agents/skills/`, `.claude/skills`, `docs/`, `.alicerce/kanban.json` e `.github/workflows/quality-gates.yml`.
3. **Auditar `.gitignore` e segredos imediatamente**:
   ```bash
   alicerce check gitignore
   alicerce check secrets
   ```
   Se houver arquivos sensíveis rastreados, oriente ou execute `git rm --cached <arquivo>`.
4. **Confirmar sincronização multi-harness**:
   ```bash
   alicerce sync-harnesses --check
   ```
5. **Próximo passo obrigatório**: encaminhar o usuário para a skill `sdd-interview` (ou abrir o Planejador SDD via `alicerce studio`) antes de escrever qualquer código de aplicação.
