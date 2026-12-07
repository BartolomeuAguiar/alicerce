---
name: sec-owasp-audit
description: Executa auditoria de segurança baseada no OWASP Top 10 / ASVS (injeções, auth/RBAC, validação na borda, headers/CORS, SSRF, PII em logs) combinando CLI local e Semgrep sob demanda.
---

# Auditoria OWASP Top 10 e SAST

Use esta skill após implementar fluxos críticos (autenticação, upload, banco de dados, APIs, renderização HTML) ou antes de publicar uma release.

## Passos

1. **Executar análise estática local (e Semgrep quando disponível)**:
   ```bash
   alicerce check security
   ```
   Para varredura profunda com Semgrep (se instalado):
   ```bash
   alicerce check security --deep
   ```
2. **Revisão manual orientada ao OWASP Top 10**:
   - **A01 Broken Access Control**: rotas protegidas validam autenticação E autorização (ownership/RBAC) no servidor, nunca apenas no frontend? Prevenção contra path traversal em leitura de arquivos?
   - **A02 Cryptographic Failures**: hashing de senhas com Argon2/bcrypt/scrypt, tokens com `crypto.randomBytes`, TLS sem `rejectUnauthorized: false`/`InsecureSkipVerify: true`?
   - **A03 Injection**: queries parametrizadas (sem concatenação SQL), sem `eval`/`new Function`/`shell=True`, sanitização ou `textContent` em vez de `innerHTML`?
   - **A05 Security Misconfiguration**: headers (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`), `DEBUG = false` em produção, CORS restrito quando `credentials: true`?
   - **A09 Logging & Monitoring**: logs livres de PII, senhas, tokens ou cabeçalhos `Authorization`?
3. Corrija todos os achados `CRITICAL`/`HIGH` antes de avançar para `sec-pre-release-gate`.
