# Plano de Tarefas — {{FEATURE_TITLE}} (`{{FEATURE_SLUG}}`)

> Máximo de 2 níveis hierárquicos. Execute uma tarefa por vez mantendo o Kanban sincronizado.

- [ ] 1. Preparação de contrato e testes base (`{{REQ_PREFIX}}-01`, `{{REQ_PREFIX}}-02`)
  - [ ] 1.1 Criar testes automatizados iniciais cobrindo caminho feliz e entradas inválidas
  - [ ] 1.2 Documentar variáveis/contratos novos se necessário
- [ ] 2. Implementação do núcleo de `{{FEATURE_SLUG}}` (`{{REQ_PREFIX}}-01`)
  - [ ] 2.1 Implementar módulo principal e validações de borda
  - [ ] 2.2 Integrar na CLI / API / UI mantendo padrões de segurança
- [ ] 3. Verificação final e qualidade (`{{REQ_PREFIX}}-02`, `{{REQ_PREFIX}}-03`)
  - [ ] 3.1 Rodar `alicerce feature verify {{FEATURE_SLUG}}` e `alicerce gate all`
  - [ ] 3.2 Concluir revisão (e `human_review` se tamanho >= M)
