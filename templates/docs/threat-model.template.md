# Threat Model (STRIDE-lite)

## 1. Ativos Sensíveis e Fronteiras de Confiança
- **Ativos**: credenciais (`.env`), dados de usuários/PII, tokens de sessão, banco local/remoto.
- **Fronteiras de confiança**: entrada do usuário (HTTP/CLI/UI) -> núcleo de negócio -> armazenamento/integrações externas.

## 2. Matriz de Ameaças e Mitigações

| Categoria STRIDE | Cenário de Risco | Impacto | Mitigação Obrigatória | Verificação |
| :--- | :--- | :--- | :--- | :--- |
| **Spoofing** | Acesso não autenticado ou token forjado | Alto | Auth no servidor + segredos fora do Git | Teste de integração / OWASP audit |
| **Tampering** | Injeção (SQL/Command/XSS) ou Path Traversal | Crítico | Parametrização, `shell: false`, `textContent`, validação de path | `alicerce check security` + testes |
| **Repudiation** | Ações críticas sem rastro | Médio | Logs estruturados sem vazar PII/tokens | Revisão de logs |
| **Info Disclosure** | Vazamento de `.env`, chaves ou stack traces | Crítico | `.gitignore` auditado + scanner de segredos + erros genéricos | `alicerce check secrets` + Gitleaks |
| **Denial of Service** | Payload gigante ou loop sem limite | Médio | Limite de payload/timeout em comandos e endpoints | Testes de borda |
| **Elevation of Privilege** | Bypass de autorização / RBAC | Crítico | Checagem de permissão por recurso no backend | Testes de autorização |
