# ADR-0001: Núcleo Zero-Dependência em Node.js 22 ESM e Padrão Multi-Harness Canônico

- **Status**: Aceito
- **Data**: 2026-12-07
- **Requisitos Relacionados**: REQ-01, REQ-02, REQ-03, REQ-04

## Contexto
Um scaffold de SDD e governança precisa funcionar imediatamente ao ser copiado ou instalado em projetos JS/TS, Python, Go, Flutter ou Web sem exigir instalação pesada de dezenas de pacotes ou depender de um único IDE de IA.

## Decisão
1. Implementar a CLI (`bin/alicerce.mjs`), os verificadores (`core/`) e o servidor web (`studio/`) exclusivamente com módulos nativos do **Node.js 22+ ESM** (zero dependências em `package.json`).
2. Centralizar as skills no padrão aberto `SKILL.md` em `.agents/skills/` e manter `.claude/skills` sincronizado via symlink relativo (com fallback de cópia espelhada em sistemas sem symlink), além de `AGENTS.md` como contrato único importado por `CLAUDE.md`.
3. Delegar ferramentas pesadas (Gitleaks, Semgrep, Trivy, Playwright) para o GitHub Actions CI e execução sob demanda (`--deep`), mantendo os hooks locais instantâneos.

## Alternativas Consideradas
- **CLI em Python ou pacotes npm de terceiros**: exigiria `npm install` ou `venv` em todo projeto alvo, aumentando atrito e superfície de supply chain.
- **Duplicar manualmente pastas de skills por IDE**: geraria divergência rápida entre Antigravity, Claude Code, Cursor e Codex.

## Consequências
- **Positivas**: instalação instantânea, zero vulnerabilidades transitivas no núcleo, `pre-commit` abaixo de 1 segundo e portabilidade real entre harnesses.
- **Trade-offs**: regras locais de SAST são mais simples do que Semgrep completo, compensado pela integração opcional com `semgrep --deep` e pelo job `deep-security` no CI.
