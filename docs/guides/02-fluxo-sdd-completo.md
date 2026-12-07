# Guia 02 — Fluxo SDD Completo (Do Zero ao Deploy Sólido)

No **Vibe Coding comum**, o usuário digita um pedido solto no chat e o modelo tenta adivinhar arquitetura, regras, telas e dependências — gastando muitos tokens em correções e criando código frágil.

No **Vibe Coding Sólido** com o Alicerce v2.0, quem define o problema, os limites e os critérios de aceitação é **você**; a IA executa com contexto enxuto e validação determinística.

---

## 1. Visão Geral do Ciclo Completo

```mermaid
flowchart LR
    A["1. Bootstrap (init + doctor)"] --> B["2. Constituição & Steering"]
    B --> C["3. Spec 5 Blocos (sdd-interview)"]
    C --> D["4. Features EARS & Clarify (sdd-clarify)"]
    D --> E["5. Arquitetura, ADR & Threat Model"]
    E --> F["6. Design Handoff (opcional UI)"]
    F --> G["7. Context Pack + 1 Tarefa por Vez"]
    G --> H["8. Review + Human Review (M/L/XL)"]
    H --> I["9. QA Guiado & Release Gate"]
```

---

## 2. Tutorial Prático Passo a Passo (Exemplo Real: Feature `controle-despesas`)

### Passo 1 — Ajustar a Constituição e o Steering (uma vez por projeto)
1. Abra [`docs/constitution.md`](../constitution.md) e revise os princípios inegociáveis (ex.: stack permitida, proibições de segurança, regras de revisão).
2. Abra [`docs/steering.md`](../steering.md) e registre a stack real do projeto (ex.: Node 22 + PostgreSQL, padrão de erros, formato de testes).

### Passo 2 — Preencher os 5 Blocos em `docs/specs/00-spec.md`
Você pode preencher manualmente usando a skill `sdd-interview` ou visualmente pelo **Alicerce Studio** (`alicerce studio` → aba **1. SDD, Features & Contexto**):

1. **Propósito e Dor**: por que o sistema existe e qual dor resolve.
2. **Público-Alvo e Critério de Sucesso**: quem usa e como medir sucesso na v1.
3. **Regras de Negócio e Escopo Negativo**: regras essenciais **+ tudo o que fica explicitamente FORA da v1** (ex.: *"sem login social nem exportação PDF na v1"*).
4. **Prioridades MoSCoW (`REQ-01..`)**: separe `MUST` (núcleo) de `SHOULD` / `COULD`.
5. **Visual, Stack e NFRs**: plataformas, segurança/PII, acessibilidade WCAG 2.1 AA e performance.

### Passo 3 — Criar um Pacote por Feature com Sintaxe EARS
Para não concentrar tudo em um arquivo gigante conforme o sistema cresce, crie pacotes isolados por feature:

```bash
# 1. Simule primeiro sem gravar arquivos (--dry-run)
alicerce feature new controle-despesas --title "Controle de Despesas" --dry-run

# 2. Crie o pacote (requirements.md, design.md, tasks.md)
alicerce feature new controle-despesas --title "Controle de Despesas"
```

Edite `docs/specs/controle-despesas/requirements.md` usando critérios **EARS** (*Easy Approach to Requirements Syntax*):

```markdown
- **REQ-CONTROLE-DESPESAS-01 (MUST)**: WHEN o usuário enviar uma despesa com valor positivo e categoria válida, THE SYSTEM SHALL persistir o lançamento e atualizar o saldo mensal.
- **REQ-CONTROLE-DESPESAS-02 (MUST)**: IF o valor informado for menor ou igual a zero, THEN THE SYSTEM SHALL rejeitar a operação com erro 400 sem gravar dados.
```

> **Por que EARS funciona?** Frases como `WHEN ... SHALL` e `IF ... THEN ... SHALL` removem ambiguidade e se transformam diretamente em casos de teste (caminho feliz + caso de erro).

### Passo 4 — Caçar Ambiguidades e Verificar Rastreabilidade (`spec analyze`)
Sempre que houver dúvida aberta durante a especificação, escreva literalmente `[NEEDS CLARIFICATION: pergunta]`. Antes de codar, rode:

```bash
alicerce spec analyze
alicerce feature verify controle-despesas
```

O analisador verifica:
- Se existe algum `[NEEDS CLARIFICATION]`, `TBD` ou `???` aberto (bloqueia com `HIGH`).
- Se a feature possui critérios EARS válidos.
- Se todos os requisitos `MUST` possuem tarefas vinculadas no Kanban.
- Se alguma tarefa referencia um `REQ-xx` inexistente.

Se houver lacunas, ative a skill **`sdd-clarify`** no seu agente de IA para refiná-las com você antes de avançar.

### Passo 5 — Arquitetura, Threat Model e Kanban (`sdd-architecture`)
Peça ao seu agente para ativar a skill **`sdd-architecture`**:
1. Cria um ADR em `docs/adr/0001-...md` registrando decisões de banco/framework.
2. Atualiza `docs/security/threat-model.md` (STRIDE-lite).
3. Cria tarefas atômicas no Kanban ligadas aos requisitos e tamanhos:
   ```bash
   alicerce kanban add --title "Validar criação de despesa" --req REQ-CONTROLE-DESPESAS-01 --size s --priority high
   alicerce kanban add --title "Fechamento mensal consolidado" --req REQ-CONTROLE-DESPESAS-02 --size m --priority high --blocked-by TASK-004
   ```

### Passo 6 — Design Handoff (Se houver interface gráfica)
Ative a skill **`sdd-design-handoff`** antes de gerar telas:
- Produz `docs/design/design-brief.md` com tokens de cor (contraste WCAG AA), breakpoints (`360px`, `768px`, `1280px`) e prompts prontos para ferramentas como **Google Stitch** ou geradores de logo/assets.

### Passo 7 — Micro-Specs `.sdd`, Context Pack e Implementação Incremental
Em módulos críticos ou pastas de código que cresceram, crie micro-specs locais ao lado do código:

```bash
alicerce sdd new src/despesas/calculadora.js
# Cria src/despesas/calculadora.sdd (Intent, Contract, Boundaries, Invariants, Tests)
```

Antes de pedir ao agente para implementar uma tarefa, monte o **Context Pack** mínimo dentro do orçamento de tokens:

```bash
alicerce context src/despesas/calculadora.js --feature controle-despesas --budget 4000 --print
```

Depois, conduza a implementação **1 card do Kanban por vez** usando a skill **`sdd-implement`**:
1. Mova o card para `in_progress` (o Kanban impõe `WIP <= 3` e valida `blockedBy`).
2. Implemente o código + testes automatizados (`test-strategy-tdd`).
3. Execute comandos de teste através do compactador para economizar 60–90% de tokens:
   ```bash
   alicerce compact -- npm test
   ```
4. Rode `alicerce gate pre-push` e mova para `verify`.

### Passo 8 — Code Review, Revisão Humana (`M/L/XL`) e Bug Fixes
- Use a skill **`code-review-simplify`** para revisar o diff contra `docs/constitution.md`, EARS e OWASP.
- Se a tarefa tiver tamanho `M`, `L` ou `XL`, o **Autonomy Gate** do Kanban bloqueará `done` até que um humano aprove:
  ```bash
  alicerce kanban move TASK-004 human_review
  alicerce kanban approve TASK-004 --done
  ```
- Para corrigir qualquer defeito encontrado durante o desenvolvimento sem improvisar, use a skill **`sdd-bugfix`** (reproduzir com teste falhando → isolar causa raiz → corrigir o mínimo → validar regressão).

### Passo 9 — Agente Professor (`/helpchat` Somente-Leitura)
Não entendeu alguma função, regex ou decisão arquitetural gerada pela IA? Ative a skill **`teacher-mentor`** em uma conversa paralela:
> Ela opera estritamente em **modo leitura** (proibida de editar arquivos) e explica o trecho em linguagem didática com base no código real e na spec.

### Passo 10 — QA Guiado, Evidence Ledger e Publicação
1. Preencha e execute o roteiro de validação ponta a ponta em `docs/qa/guided-qa.md` com a skill **`test-guided-qa`**.
2. Rode os portões finais e verifique a trilha criptográfica:
   ```bash
   alicerce gate all
   alicerce ledger verify
   git status --short
   git ls-files
   ```
3. Publique com segurança seguindo **`release-publish`**.
