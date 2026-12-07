---
name: sec-pre-release-gate
description: Consolida todos os controles de segurança pré-publicação (segredos, .gitignore, SAST, deps, Threat Model e permissões) gerando docs/reports/release-readiness.md.
---

# Gate Consolidado de Prontidão e Segurança

Use esta skill como última barreira de segurança antes de publicar, fazer deploy ou abrir PR de release.

## Passos

1. **Rodar a bateria completa de verificações**:
   ```bash
   alicerce gate all
   ```
2. **Conferir mitigação do Threat Model**:
   - Abra `docs/security/threat-model.md` e confirme que cada ameaça `Alta` ou `Crítica` listada possui mitigação implementada e testada.
3. **Gerar relatório `docs/reports/release-readiness.md`**:
   - Resuma: data, commit/branch, resultado do `alicerce gate all`, vulnerabilidades aceitas/mitigadas, itens pendentes e decisão final (`APROVADO` ou `BLOQUEADO`).
4. Só libere `release-publish` quando `alicerce gate all` retornar código `0` e não restarem achados `CRITICAL` ou `HIGH`.
