# Steering Guide (Direcionamento Técnico do Projeto)

> Documento vivo de convenções técnicas da equipe e dos agentes de IA (inspirado no Specly `steering.md`).

## 1. Stack e Runtime
- **Linguagem / Runtime**: _Ex.: Node.js >= 22 ESM / Python 3.12 / Go 1.24_
- **Gerenciador de Pacotes & Lockfile**: _Ex.: npm + package-lock.json_

## 2. Organização de Pastas
- `docs/constitution.md`: princípios imutáveis do projeto.
- `docs/specs/`: especificação principal (`00-spec.md`) e pacotes por feature (`<slug>/`).
- `docs/adr/`: registros de decisões arquiteturais.
- `tests/`: testes automatizados espelhando os módulos.

## 3. Padrões de Código e Tratamento de Erros
- Valide entradas cedo e falhe de forma explícita com mensagens claras (sem `catch` silencioso).
- Nunca escreva segredos literais ou caminhos de máquina (`C:\...`, `/Users/...`, `/home/...`).
- Documente toda variável de ambiente em `.env.example`.

## 4. Fluxo de Trabalho e Commits
- Use **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- Rode `alicerce gate pre-push` antes de enviar alterações e mantenha as tarefas no Kanban sincronizadas.
