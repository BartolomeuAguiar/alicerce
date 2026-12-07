# Constituição do Projeto — Alicerce

> Princípios inegociáveis que governam todas as especificações, arquiteturas, revisões e código do Alicerce.

## 1. Núcleo Zero-Dependência e Portabilidade
- Todo o núcleo (`bin/`, `core/`, `studio/`) deve usar exclusivamente Node.js 22+ ESM puro sem dependências em `package.json`.
- Nenhum código ou teste pode depender de caminhos absolutos locais ou de um único SO.

## 2. Spec-Driven & Escopo Negativo
- Toda evolução passa primeiro por `docs/specs/00-spec.md` (ou feature specs EARS), `.sdd` co-localizados e tarefas vinculadas no Kanban.
- Ambiguidades críticas devem ser marcadas com `[NEEDS CLARIFICATION]` e resolvidas com `spec analyze` antes de concluir.

## 3. Segurança e Política `.gitignore`
- Jamais versionar `.env`, chaves privadas, `.alicerce/reports/` ou `.alicerce/ledger.jsonl`.
- Comandos externos usam `spawnSync` com `shell: false`; UI web proíbe `innerHTML` e aplica `CSP` restritiva; `pre-commit` e `pre-push` nunca podem ser desabilitados.

## 4. Economia de Tokens e Guardrails
- Prefira context packs enxutos (`alicerce context`), saída compactada (`alicerce compact --`) e revisões humanas obrigatórias para tarefas `M/L/XL`.
