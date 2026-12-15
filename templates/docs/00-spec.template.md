# Especificação do Projeto (SDD — Padrão Sommerville)

> Estruturado segundo os preceitos de Engenharia de Requisitos de Ian Sommerville: Requisitos de Usuário vs. Sistema, Funcionais (RF), Não-Funcionais (RNF), Domínio, Obrigatórios vs. Opcionais e Fronteira do Sistema.

## 1. Propósito, Viabilidade e Dor
- **Problema atual**: _Descreva a dor principal que motivou este sistema e como é resolvido hoje._
- **Objetivo da v1**: _O que o sistema entrega para eliminar ou reduzir essa dor._
- **Viabilidade e restrições**: _Restrições de prazo, orçamento, ambiente ou integração._

## 2. Stakeholders, Público-Alvo e Critério de Sucesso
- **Usuários principais e stakeholders**: _Perfis de quem utiliza, administra ou é impactado pelo sistema._
- **Critério de sucesso mensurável**: _Métrica ou resultado objetivo que comprova sucesso na v1._

## 3. Fronteira do Sistema: O que DEVE Fazer vs. O que NÃO Deve Fazer
### O que o Sistema DEVE Fazer (Regras e Capacidades Essenciais)
- _Capacidade/Regra essencial 1_
- _Capacidade/Regra essencial 2_

### O que o Sistema NÃO Deve Fazer (Escopo Negativo / Exclusões Explícitas)
- _Não implementar recursos não solicitados nesta lista._
- _Ex.: sem painel administrativo multi-tenant na v1._

## 4. Catálogo de Requisitos (Obrigatórios vs. Opcionais)

> Classifique cada requisito por **Tipo** (`RF` Funcional, `RNF` Não-Funcional, `DOM` Domínio), **Obrigatoriedade** (`Obrigatório` ou `Opcional`) e **Prioridade MoSCoW** (`MUST`, `SHOULD`, `COULD`, `WON'T`).

| ID | Tipo | Obrigatoriedade | Requisito | Prioridade | Critério de Aceitação Verificável |
| :--- | :--- | :--- | :--- | :--- | :--- |
| REQ-01 | RNF | Obrigatório | Validação de entradas na borda (rejeitar dados inválidos com erro estruturado) | MUST | IF entrada inválida ou fora do schema for recebida, THEN THE SYSTEM SHALL rejeitar sem alterar o estado |
| REQ-02 | RNF | Obrigatório | Proteção de segredos, credenciais e dados sensíveis/PII (sem exposição em logs ou repositório) | MUST | WHEN ocorrer log ou resposta de erro, THE SYSTEM SHALL omitir segredos/PII e bloquear arquivos .env |
| REQ-03 | RNF | Obrigatório | Tratamento explícito de erros e integridade de estado (sem falhas silenciosas) | MUST | IF uma operação falhar, THEN THE SYSTEM SHALL informar erro claro e manter consistência dos dados |
| REQ-04 | RNF | Obrigatório | Acessibilidade e usabilidade (teclado, labels semânticos e contraste WCAG 2.1 AA) | MUST | WHILE a interface estiver em uso, THE SYSTEM SHALL manter navegação por teclado e contraste >= 4.5:1 |
| REQ-05 | RF | Obrigatório | _Funcionalidade núcleo do projeto_ | MUST | _Dado X, quando Y, então Z_ |
| REQ-06 | RF | Opcional | _Melhoria desejável para v1.x_ | SHOULD | _Dado X, quando Y, então Z_ |

## 5. Requisitos Não-Funcionais (Sommerville) e Stack
- **RNF de Produto** (Usabilidade, Eficiência/Performance, Confiabilidade, Segurança): _WCAG 2.1 AA, tempo de resposta, proteção de dados/PII, validação na borda._
- **RNF Organizacionais** (Padrões, Entrega, Implementação): _Stack alvo, convenções de código, testes automatizados._
- **RNF Externos** (Regulatórios, Éticos, Interoperabilidade): _LGPD/privacidade, compatibilidade cross-OS/navegadores._

## 6. Modelagem de Sistema e Histórico de Decisões
- **Modelos de Sistema (Casos de Uso, Classes, DER e MER)**: ver [docs/specs/01-models.md](./01-models.md).
- **Histórico de Mudanças Aceitas e Rejeitadas**: ver [docs/specs/02-decision-history.md](./02-decision-history.md) (consultar antes de propor novas soluções para evitar repetir práticas rejeitadas).

## 7. Resumo dos Requisitos Levantados
- **Obrigatórios (`MUST`)**: _preenchido automaticamente por `alicerce spec summary` ou pelo Studio._
- **Opcionais (`SHOULD`/`COULD`)**: _contagem e escopo futuro._
- **Exclusões (`WON'T` / O que NÃO deve fazer)**: _itens explicitamente fora de escopo._
