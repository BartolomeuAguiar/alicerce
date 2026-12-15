---
name: sdd-clarify
description: 'Caça ambiguidades em specs (inspirado no Spec Kit /clarify e Specly EARS): executa alicerce spec analyze, entrevista o usuário sobre lacunas, valida 01-models.md e converte requisitos vagos em critérios testáveis EARS.'
---
# Refinamento e Clarificação de Specs (`/clarify`)

Use esta skill sempre que existir qualquer `[NEEDS CLARIFICATION]`, `TBD`, requisito vago ou lacuna em `docs/specs/00-spec.md` ou `docs/specs/01-models.md` antes de partir para design ou implementação.

## Passos

1. **Analisar consistência cruzada, ambiguidades e modelos**:
   ```bash
   alicerce spec analyze
   ```
   Verifique também `docs/specs/02-decision-history.md` para garantir que nenhuma clarificação reintroduza uma solução já rejeitada.
2. **Entrevistar o usuário de forma focada**:
   - Agrupe até 5 perguntas objetivas cobrindo apenas as lacunas reais encontradas (`REQ-xx` sem critério verificável, conflitos entre Obrigatório/Opcional e Escopo Negativo, ou inconsistências entre `00-spec.md` e `01-models.md`).
3. **Converter para sintaxe EARS** (em `docs/specs/<feature>/requirements.md` ou `docs/specs/00-spec.md`):
   - `WHEN <gatilho>, THE SYSTEM SHALL <comportamento observável>`
   - `IF <condição de erro>, THEN THE SYSTEM SHALL <resposta segura>`
4. **Atualizar modelos se necessário** (`docs/specs/01-models.md`) mantendo rastreabilidade entre `REQ-xx`, Casos de Uso, Classes, DER e MER.
5. **Revalidar até zerar ambiguidades**:
   ```bash
   alicerce spec analyze
   alicerce spec summary
   ```
   Se houver features por pasta (`docs/specs/<slug>/`), rode também `alicerce feature verify <slug>`.
