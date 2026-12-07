# Steering Guide — Alicerce

## 1. Stack e Runtime
- **Runtime**: Node.js `>= 22.0.0` ESM (`"type": "module"`).
- **Test Runner**: `node --test` + `node:assert/strict`.

## 2. Convenções de Código
- Módulos em `core/` retornam objetos JSON estruturados e nunca encerram o processo (`process.exit` apenas na camada CLI `bin/alicerce.mjs`).
- Proteja toda leitura de caminhos com validação contra path traversal dentro de `rootDir`.
- Sempre crie testes em `tests/*.test.mjs` usando diretórios temporários em `os.tmpdir()` com limpeza em `after`.

## 3. Qualidade Contínua
- Antes de commitar, rode `node --test tests/*.test.mjs`, `node bin/alicerce.mjs spec analyze` e `node bin/alicerce.mjs gate all`.
