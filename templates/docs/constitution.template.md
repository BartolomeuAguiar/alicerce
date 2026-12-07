# Constituição do Projeto

> Princípios inegociáveis que governam todas as especificações, arquiteturas, revisões e código gerado por humanos ou agentes de IA.

## 1. Qualidade e Clareza (SDD-First)
- Nenhuma funcionalidade de aplicação entra em código sem especificação aprovada e critério de aceitação verificável.
- Ambiguidades críticas devem ser marcadas com `[NEEDS CLARIFICATION: ...]` e resolvidas antes da implementação.
- Respeite rigorosamente o **Escopo Negativo** — não invente recursos extras sem aprovação explícita.

## 2. Arquitetura KISS e Simplicidade
- Prefira soluções simples, modulares e com o menor número possível de dependências externas.
- Mudanças devem ser pequenas, focadas na tarefa do Kanban e acompanhadas de testes determinísticos.

## 3. Segurança por Padrão
- Jamais commitar `.env`, chaves privadas, tokens ou credenciais reais.
- Toda entrada externa deve ser validada na borda; comandos externos usam lista de argumentos (`shell: false`).
- Nenhum gate de segurança, linter ou teste pode ser desabilitado para forçar aprovação.

## 4. Compatibilidade e Economia de Contexto
- Mantenha `.env.example` sincronizado com todas as variáveis usadas no código e evite caminhos absolutos locais.
- Use micro-specs `.sdd` e `alicerce context` para manter o contexto enxuto antes de chamar agentes.
