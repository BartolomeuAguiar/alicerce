---
name: sdd-bugfix
description: Fluxo estruturado de diagnóstico e correção de bugs (inspirado no Spec Kit): reproduz com teste falhando, isola causa raiz, aplica correção mínima e valida regressão com alicerce gate pre-push.
---

# Fluxo Estruturado de Bug Fix

Use esta skill para diagnosticar e corrigir defeitos sem introduzir regressões nem alterar escopo não relacionado.

## Passos

1. **Coletar contexto mínimo do módulo afetado**:
   ```bash
   alicerce context <caminho-do-modulo> --budget 4000
   ```
2. **Reproduzir antes de corrigir (Red)**:
   - Escreva ou execute um teste automatizado que falhe demonstrando o bug de forma determinística.
   - Use `alicerce compact -- <comando-de-teste>` para economizar tokens ao inspecionar falhas.
3. **Isolar causa raiz e verificar impactos**:
   - Verifique se a correção exige ajuste no contrato (`docs/specs/` ou `<arquivo>.sdd`) ou se é apenas desvio de implementação.
4. **Aplicar correção mínima (Green) e checar regressão**:
   - Faça o patch estritamente necessário.
   - Rode os testes e o gate completo:
     ```bash
     alicerce gate pre-push
     ```
5. Registre a tarefa/correção no Kanban (`alicerce kanban`) respeitando o limite de tamanho e `human_review` quando aplicável (`M/L/XL`).
