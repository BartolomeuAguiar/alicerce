---
name: sec-deps-supply-chain
description: Audita vulnerabilidades de dependências, lockfiles, licenças e segurança da cadeia de suprimentos (npm audit, pip-audit, govulncheck, Trivy, pinagem de Actions).
---

# Segurança de Dependências e Supply Chain

Use esta skill sempre que adicionar dependências novas, atualizar pacotes ou revisar workflows de CI.

## Passos

1. **Verificar presença de lockfiles e manifestos**:
   ```bash
   alicerce check compat
   alicerce check security
   ```
2. **Rodar auditoria nativa da stack detectada**:
   - **Node**: `npm audit --audit-level=high` (ou equivalente `pnpm audit`)
   - **Python**: `pip-audit` (quando instalado)
   - **Go**: `govulncheck ./...` (quando instalado)
   - **Multi-stack / Container (CI ou local)**: `trivy fs . --severity HIGH,CRITICAL`
3. **Checklist de Supply Chain**:
   - Lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `poetry.lock`, `uv.lock`, `go.sum`) estão versionados no Git?
   - A adição de dependência é realmente necessária (evitar pacotes abandonados ou typosquatting)?
   - Workflows em `.github/workflows/*.yml` usam permissões mínimas (`permissions: contents: read`) e versões explícitas de actions?
   - Scripts de instalação/postinstall suspeitos foram revisados?
