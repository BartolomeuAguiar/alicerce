---
name: harness-sync
description: Valida e sincroniza contratos e skills entre Antigravity, Claude Code, Cursor, Codex e GitHub Copilot mantendo AGENTS.md, CLAUDE.md, .agents/skills e .claude/skills alinhados.
---

# Sincronização Multi-Harness

Use esta skill sempre que adicionar, editar ou migrar skills/regras, ou quando trocar de IDE/harness de IA.

## Passos

1. **Executar validação e sincronização automática**:
   ```bash
   alicerce sync-harnesses
   ```
2. **Verificar conformidade detalhada**:
   ```bash
   alicerce sync-harnesses --check
   alicerce check compat
   ```
3. **Critérios obrigatórios verificados**:
   - `AGENTS.md` presente na raiz e enxuto (<= 150 linhas, sem frontmatter YAML).
   - `CLAUDE.md` curto referenciando `@AGENTS.md`.
   - `.cursor/rules/*.mdc` com frontmatter válido (`description`, `globs`, `alwaysApply`).
   - Cada pasta em `.agents/skills/<nome>/SKILL.md` possui `name` idêntico ao nome da pasta e `description` objetiva.
   - `.claude/skills` aponta via symlink válido para `../.agents/skills` (ou espelhamento íntegro quando symlink não é suportado pelo SO).
4. Se alguma divergência for detectada, corrija a fonte canônica em `.agents/skills/` ou `AGENTS.md` (nunca edite apenas a cópia espelhada) e reexecute `alicerce sync-harnesses --check`.
