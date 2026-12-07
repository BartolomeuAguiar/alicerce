# Threat Model — Alicerce

## 1. Ativos Sensíveis e Fronteiras de Confiança
- **Ativos**: arquivos `.env`, chaves/tokens locais do projeto alvo, código-fonte analisado, estado de `.alicerce/kanban.json` e `.alicerce/spec.json`.
- **Fronteiras de confiança**:
  1. Arquivos do projeto alvo lidos pelos scanners (`core/checks/`).
  2. Requisições HTTP locais recebidas pelo Alicerce Studio (`studio/server.mjs`).
  3. Subprocessos disparados para ferramentas locais (`git`, `npm`, `pytest`, `go`, `ruff`, `semgrep`).

## 2. Matriz de Ameaças e Mitigações

| Categoria STRIDE | Cenário de Risco | Impacto | Mitigação Implementada | Verificação |
| :--- | :--- | :--- | :--- | :--- |
| **Tampering / Path Traversal** | Leitura arbitrária fora de `studio/public/` via `GET /../...` | Alto | Rejeição de `..` + `path.resolve` validado com `PUBLIC_DIR + path.sep` | `tests/studio-api.test.mjs` |
| **Injection (Command)** | Injeção de shell ao rodar ferramentas da stack | Crítico | `spawnSync` com `shell: false` e argumentos fixos em array (`core/runner.mjs`) | Revisão de `core/runner.mjs` |
| **Injection (XSS)** | Conteúdo de arquivo ou tarefa renderizado com `innerHTML` no Studio | Alto | Construção 100% via `createElement` + `textContent` e `CSP` restritiva (`script-src 'self'`) | `alicerce check security` + `tests/studio-api.test.mjs` |
| **Info Disclosure** | Exposição do Studio para rede local/externa ou vazamento de `.env` | Crítico | Bind exclusivo em `127.0.0.1`, scanner de segredos e `.gitignore` auditado antes do commit | `tests/secrets.test.mjs` + `tests/gitignore.test.mjs` |
| **Denial of Service** | Loops de symlink ou arquivos binários gigantes nos scanners; payload HTTP gigante | Médio | Skip de symlinks na varredura, limite de 1 MB por arquivo e limite de 1 MB no JSON do Studio | `core/utils.mjs` + `studio/server.mjs` |
