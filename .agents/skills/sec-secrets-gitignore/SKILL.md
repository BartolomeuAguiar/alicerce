---
name: sec-secrets-gitignore
description: Audita vazamento de segredos, arquivos .env, chaves privadas e cobertura obrigatória do .gitignore antes de qualquer commit ou push.
---

# Segurança de Segredos e Política de `.gitignore`

Use esta skill antes de commits, pushes, criação de novos projetos ou após adicionar novas dependências/serviços.

## Passos

1. **Executar checks determinísticos**:
   ```bash
   alicerce check secrets
   alicerce check gitignore
   ```
2. **Auditoria de arquivos rastreados no Git**:
   ```bash
   git status --short
   git ls-files
   ```
3. **Remediação se houver violação**:
   - **Arquivo sensível rastreado** (`.env`, `*.pem`, `*.key`, `credentials.json`, banco local `*.db`/`*.sqlite`):
     1. Adicione o padrão ao `.gitignore`.
     2. Remova do índice sem apagar o arquivo local (ou apague se for temporário):
        ```bash
        git rm --cached <arquivo>
        ```
     3. Se o segredo real já foi commitado anteriormente, instrua o usuário a **rotacionar a chave imediatamente** (apagar no último commit não remove do histórico).
   - **Segredo hardcoded no código**: mova para variável de ambiente, adicione o nome com valor placeholder em `.env.example` e leia via `process.env` / `os.getenv`.
   - **Falso positivo comprovado em fixture de teste**: prefira montar o valor dinamicamente no teste ou documentar explicitamente em `.alicerceignore` / `alicerce-ignore-line`.
