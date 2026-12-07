---
name: sdd-interview
description: Conduz entrevista estruturada nos 5 blocos do Vibe Coding Sensato (dor, público, regras + escopo negativo, prioridades MoSCoW, UX/NFRs) para gerar docs/specs/00-spec.md antes de codar.
---

# Entrevista Estruturada SDD (5 Blocos)

Use esta skill antes de qualquer arquitetura ou código quando `docs/specs/00-spec.md` estiver vazio ou incompleto.

## Os 5 Blocos Obrigatórios

Faça perguntas objetivas (agrupadas quando possível) cobrindo:

1. **Propósito e Dor**: por que o sistema existe, qual problema resolve e como o usuário resolve hoje sem ele.
2. **Público e Critério de Sucesso**: quem são os perfis de usuário e qual métrica/resultado comprova sucesso na v1.
3. **Regras de Negócio e Escopo Negativo**:
   - Regras essenciais e restrições de domínio.
   - **O que fica explicitamente FORA da v1** (evita que agentes inventem auth, dashboards extras ou tabelas não pedidas).
4. **Prioridades (MoSCoW)**: classificar funcionalidades em `MUST` (núcleo mínimo), `SHOULD`, `COULD` e `WON'T`, atribuindo IDs `REQ-01`, `REQ-02`, ... com critérios de aceitação verificáveis.
5. **Visual, Stack e Requisitos Não-Funcionais (NFRs)**:
   - Identidade visual e plataformas-alvo (desktop, mobile, navegadores, CLI).
   - Segurança (dados sensíveis/PII, auth, limites), compatibilidade, acessibilidade (WCAG 2.1 AA) e performance esperada.

## Entrega

1. Grave a especificação consolidada em `docs/specs/00-spec.md` seguindo `templates/docs/00-spec.template.md` (ou atualize via `alicerce studio`).
2. Se houver ambiguidades críticas ou conflito entre prioridades `MUST`, pause e resolva com o usuário antes de avançar para `sdd-architecture`.
