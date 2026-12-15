---
name: sdd-architecture
description: Transforma docs/specs/00-spec.md e docs/specs/01-models.md em arquitetura KISS, ADRs em docs/adr/, Threat Model inicial em docs/security/threat-model.md e backlog atômico em .alicerce/kanban.json.
---
# Arquitetura SDD, Threat Model e Backlog Kanban

Use esta skill após a aprovação de `docs/specs/00-spec.md`, `docs/specs/01-models.md` e do Resumo de Requisitos, e antes de iniciar o design detalhado ou a implementação.

## Passos

1. **Ler a spec, os modelos e o histórico de decisões**:
   - Leia `docs/specs/00-spec.md` (requisitos Obrigatórios/Opcionais e o que NÃO deve fazer).
   - Leia `docs/specs/01-models.md` (Casos de Uso, Diagrama de Classes, DER, MER, Sequência e Estados) como base direta para módulos, fluxos e persistência.
   - Consulte `docs/specs/02-decision-history.md` para evitar abordagens já rejeitadas.
   - Detecte stacks existentes:
     ```bash
     alicerce detect
     ```
2. **Definir arquitetura KISS (Keep It Short and Simple)**:
   - Escolha a menor stack e estrutura de módulos que atenda aos `REQ-xx` Obrigatórios (`MUST`) sem sobre-engenharia.
   - Defina contratos claros alinhados ao Diagrama de Classes e ao MER (esquemas de dados, endpoints/CLI, variáveis `.env.example`).
3. **Registrar ADRs (`docs/adr/`)**:
   - Crie ao menos `docs/adr/0001-<decisao>.md` usando `templates/docs/adr.template.md` explicando stack escolhida, alternativas descartadas e consequências.
4. **Criar Threat Model inicial (`docs/security/threat-model.md`)**:
   - Use `templates/docs/threat-model.template.md` cobrindo ativos sensíveis, fronteiras de confiança, ameaças STRIDE-lite e mitigações obrigatórias.
5. **Popular o Kanban (`.alicerce/kanban.json`)**:
   - Quebre apenas o escopo aprovado em tarefas atômicas vinculadas a `REQ-xx` usando:
     ```bash
     alicerce kanban add --title "..." --phase implement --priority high --req REQ-01
     ```
   - Ordene núcleo Obrigatório (`MUST`) antes de Opcionais (`SHOULD`/`COULD`).
6. Garanta que `.env.example` e `.gitignore` já estejam alinhados com a stack escolhida antes de avançar.
