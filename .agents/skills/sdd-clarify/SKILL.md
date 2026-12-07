---
name: sdd-clarify
description: Caça ambiguidades em specs (inspirado no Spec Kit /clarify e Specly EARS): executa alicerce spec analyze, entrevista o usuário sobre lacunas e converte requisitos vagos em critérios testáveis EARS.
---

# Refinamento e Clarificação de Specs (`/clarify`)

Use esta skill sempre que existir qualquer `[NEEDS CLARIFICATION]`, `TBD` ou requisito vago antes de partir para design ou implementação.

## Passos

1. **Analisar consistência cruzada e ambiguidades**:
   ```bash
   alicerce spec analyze
   ```
2. **Entrevistar o usuário de forma focada**:
   - Agrupe até 5 perguntas objetivas cobrindo apenas as lacunas reais encontradas (`REQ-xx` sem critério verificável, casos de borda ou conflitos com o escopo negativo).
3. **Converter para sintaxe EARS** (em `docs/specs/<feature>/requirements.md` ou `docs/specs/00-spec.md`):
   - `WHEN <gatilho>, THE SYSTEM SHALL <comportamento observável>`
   - `IF <condição de erro>, THEN THE SYSTEM SHALL <resposta segura>`
4. **Revalidar até zerar ambiguidades**:
   ```bash
   alicerce spec analyze
   ```
   Se houver features por pasta (`docs/specs/<slug>/`), rode também `alicerce feature verify <slug>`.
