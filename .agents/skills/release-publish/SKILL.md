---
name: release-publish
description: Prepara publicação segura do projeto no Git/GitHub após rodar alicerce gate all, auditar git status/ls-files e gerar notas de release sem vazamentos.
---

# Publicação Segura e Release

Use esta skill somente após concluir testes, QA guiado e o gate `sec-pre-release-gate`.

## Passos

1. **Executar Gate Final Completo**:
   ```bash
   alicerce gate all
   alicerce sync-harnesses --check
   ```
2. **Auditoria obrigatória de Git e `.gitignore`**:
   ```bash
   git status --short
   git ls-files
   ```
   Confirme que não há `.env`, chaves privadas, bancos locais (`*.db`, `*.sqlite`), `node_modules/`, `.venv/` ou relatórios temporários rastreados.
3. **Verificar repositório remoto e hooks**:
   - Confirme que `pre-commit` e `pre-push` estão ativos.
   - Se houver release/tag, gere resumo objetivo das funcionalidades `REQ-xx` entregues e evidências do `alicerce gate all`.
4. **Publicar apenas com aprovação explícita do usuário** para ações externas (push em branch principal, abertura de PR ou publicação de release).
