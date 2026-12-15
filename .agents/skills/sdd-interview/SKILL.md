---
name: sdd-interview
description: Conduz entrevista estruturada segundo os preceitos de Ian Sommerville (requisitos obrigatórios/opcionais, o que deve e não deve fazer, RF/RNF/Domínio) e entrega ao fim o resumo dos requisitos + 4 modelos (Casos de Uso, Classes, DER e MER) em docs/specs/01-models.md.
---
# Entrevista Estruturada SDD — Padrão Sommerville

Use esta skill antes de qualquer arquitetura ou código quando `docs/specs/00-spec.md` ou `docs/specs/01-models.md` estiverem vazios ou incompletos.

> **Consulta prévia obrigatória**: leia `docs/specs/02-decision-history.md` (se existir) para não sugerir soluções ou práticas que já foram rejeitadas anteriormente pelo usuário.

## Processo de Engenharia de Requisitos (Sommerville)

Conduza perguntas objetivas (agrupadas quando possível) cobrindo:

1. **Propósito, Viabilidade e Dor**: por que o sistema existe, qual problema resolve, como o usuário resolve hoje sem ele e quais restrições de viabilidade existem.
2. **Stakeholders, Público e Critério de Sucesso**: quem são os atores/perfis impactados e qual métrica comprova sucesso na v1.
3. **Fronteira do Sistema — O que DEVE Fazer vs. O que NÃO Deve Fazer**:
   - **O que o sistema DEVE fazer**: capacidades essenciais, regras de negócio e requisitos de domínio (`DOM`).
   - **O que o sistema NÃO deve fazer**: escopo negativo explícito (`WON'T`), evitando *scope creep* e invenções não solicitadas.
4. **Catálogo de Requisitos (Obrigatórios vs. Opcionais)**:
   - Separe **Requisitos de Usuário** (visão de negócio) e **Requisitos de Sistema** (critérios verificáveis).
   - **Nomeação e numeração automáticas**: atribua sequencialmente `REQ-01`, `REQ-02`, ... (sem pedir ao usuário para inventar códigos) e classifique cada item em **Tipo** (`RF` Funcional, `RNF` Não-Funcional, `DOM` Domínio), **Obrigatoriedade** (`Obrigatório` / `MUST` vs. `Opcional` / `SHOULD` ou `COULD`) e **Critério de Aceitação Verificável**.
5. **Requisitos Não-Funcionais (RNF — Sommerville) e Stack**:
   - **Produto**: usabilidade (WCAG 2.1 AA), eficiência/performance, confiabilidade, segurança (PII, auth, validação na borda).
   - **Organizacionais**: stack alvo, padrões de código, testes.
   - **Externos**: LGPD/privacidade, compatibilidade cross-OS/navegadores.

## Entrega Obrigatória ao Fim da Fase

1. Grave a especificação em `docs/specs/00-spec.md` seguindo `templates/docs/00-spec.template.md`.
2. Grave os modelos em `docs/specs/01-models.md` seguindo `templates/docs/01-models.template.md` e as **melhores práticas de modelagem de sistema** (pode usar `proposeModelsFromSpec` / Studio como ponto de partida):
   - **Diagrama de Casos de Uso** (`mermaid` `flowchart LR` com atores, fronteira do sistema, `<<include>>` e `<<extend>>`).
   - **Diagrama de Classes** (`mermaid` `classDiagram` com coesão, visibilidade `+`/`-`/`#`, atributos, métodos e multiplicidades).
   - **Diagrama Entidade-Relacionamento (DER)** (`mermaid` `erDiagram` normalizado em 3FN com `PK`, `FK`, `UK` e cardinalidades).
   - **Modelo Entidade-Relacionamento (MER)** (dicionário de dados tabular com tipos, nulabilidade, `ON DELETE`/`ON UPDATE` e índices).
   - **Diagramas UML Essenciais Complementares**: **Diagrama de Sequência** (`sequenceDiagram` — interação principal + erro) e **Diagrama de Estados** (`stateDiagram-v2` — ciclo de vida da entidade principal).
3. **Exiba ao usuário ao fim da entrevista**:
   - O **Resumo dos Requisitos Levantados** (contagem de Obrigatórios vs. Opcionais, RF vs. RNF, O que DEVE fazer vs. O que NÃO deve fazer — use `alicerce spec summary`).
   - Os **4 modelos gerados** (Casos de Uso, Classes, DER e MER) para validação explícita antes de avançar para `sdd-architecture`.
4. Registre decisões validadas (ou rejeitadas) em `docs/specs/02-decision-history.md`.
