---
name: compat-matrix-check
description: Verifica compatibilidade de runtimes/engines, lockfiles, paridade .env.example vs código, portabilidade cross-OS, contratos de API e compatibilidade web/browserslist.
---

# Matriz de Compatibilidade

Use esta skill ao adicionar dependências, variáveis de ambiente, scripts de build ou antes de distribuir o sistema em múltiplos ambientes.

## Passos

1. **Rodar auditoria determinística de compatibilidade**:
   ```bash
   alicerce check compat
   ```
2. **O que é verificado automaticamente**:
   - Versão mínima declarada (`engines.node`, `requires-python`, `go.mod`) vs runtime em execução.
   - Existência de lockfile correspondente ao gerenciador de pacotes.
   - **Paridade `.env.example`**: toda variável lida via `process.env`, `import.meta.env`, `os.getenv`, `os.environ` ou `os.Getenv` deve estar documentada em `.env.example`.
   - **Portabilidade Cross-OS**: ausência de caminhos absolutos locais (`C:\Users\...`, `/Users/...`, `/home/...`) e mistura de quebras de linha CRLF/LF.
   - **Web & Multi-Harness**: `<html lang>`, `<meta name="viewport">`, validade de `AGENTS.md`, `CLAUDE.md` e skills.
3. **Revisão adicional quando aplicável**:
   - Quebras de contrato em APIs públicas ou schemas de dados (versionamento/migração).
   - Compatibilidade de APIs CSS/JS alvo conforme `browserslist` do projeto.
