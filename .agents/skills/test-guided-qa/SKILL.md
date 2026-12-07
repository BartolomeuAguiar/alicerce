---
name: test-guided-qa
description: Gera e conduz o Teste Guiado passo a passo baseado em docs/specs/00-spec.md, registrando evidências em docs/qa/guided-qa.md antes da conclusão da entrega.
---

# Teste Guiado (QA Baseado em Spec)

Use esta skill quando uma tarefa ou entrega atingir a coluna `verify` no Kanban para validar o funcionamento real ponta a ponta.

## Passos

1. **Gerar ou atualizar `docs/qa/guided-qa.md`**:
   - Use `templates/docs/guided-qa.template.md` listando cada `REQ-xx` da spec, pré-condições, ação passo a passo e resultado esperado.
2. **Executar validação passo a passo**:
   - Se for CLI/API: execute os comandos reais em ambiente limpo/temporário e registre a saída observada.
   - Se for Web App: inicie o servidor local, abra no navegador (ou execute Playwright) e percorra cada etapa pedindo confirmação do usuário nos fluxos visuais críticos.
3. **Registrar status**:
   - Marque cada cenário como `PASS` ou `FAIL` com evidência resumida em `docs/qa/guided-qa.md`.
   - Somente após todos os cenários `MUST` passarem, mova os cards correspondentes para `done`:
     ```bash
     alicerce kanban move <ID> done
     ```
