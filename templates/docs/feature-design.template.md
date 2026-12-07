# Design Técnico — {{FEATURE_TITLE}} (`{{FEATURE_SLUG}}`)

## 1. Visão Geral e Objetivo
Resumo curto de como a feature atende aos requisitos `{{REQ_PREFIX}}-*` respeitando `docs/constitution.md` e `docs/steering.md`.

## 2. Arquitetura e Diagrama
```mermaid
flowchart LR
    Input["Entrada (UI / CLI / API)"] --> Validate["Validação na Borda"]
    Validate --> Core["Regra de Negócio ({{FEATURE_SLUG}})"]
    Core --> Storage["Persistência / Saída"]
```

## 3. Contratos, Schemas e Interfaces
- **Entradas**: _tipos, limites e validações_.
- **Saídas / Erros**: _formato de retorno e códigos de erro_.
- **Variáveis de Ambiente**: _listar em `.env.example` se houver_.

## 4. Fluxos e Tratamento de Estados
- Caminho feliz, estados vazios, falhas esperadas e idempotência.

## 5. Segurança, Compatibilidade e Limites
- Controles contra injeção, traversal, vazamento de segredos e impacto cross-OS/WCAG.

## 6. Estratégia de Testes
- **Unitários**: _regras puras e bordas_.
- **Integração**: _contratos e persistência em diretório temporário_.
- **QA Guiado**: _cenários ligados a `{{REQ_PREFIX}}-01` e `{{REQ_PREFIX}}-02`_.
