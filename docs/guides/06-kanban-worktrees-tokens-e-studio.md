# Guia 06 — Kanban v2, Git Worktrees, Economia de Tokens e Studio Web

---

## 1. Kanban v2 com WIP Limits, Dependências e Autonomy Gates

O arquivo `.alicerce/kanban.json` gerencia o trabalho em **6 colunas**:
`backlog` → `spec` → `in_progress` → `verify` → `human_review` → `done`

### Guardrails Ativos por Padrão
1. **Hard WIP Limits**: evita que agentes abram dezenas de frentes sem terminar nenhuma.
   - Limites padrão (`policies.wipLimits`): `backlog: 20`, `spec: 5`, `in_progress: 3`, `verify: 5`, `human_review: 5`.
   - Você pode ajustar esses limites diretamente na chave `policies.wipLimits` em `.alicerce/kanban.json`.
2. **Dependency Gate (`blockedBy`)**: uma tarefa com `blockedBy: ["TASK-001"]` não pode ir para `in_progress` nem `done` enquanto `TASK-001` não estiver em `done`.
3. **Size-based Autonomy Gate (`XS..XL`)**:
   - Tarefas pequenas (`xs`, `s`) podem fluir de `verify` para `done` após passar nos testes/gates.
   - Tarefas médias/grandes (`m`, `l`, `xl`) exigem passagem por **Revisão Humana (`human_review`)** e aprovação explícita antes de ir para `done`:
     ```bash
     alicerce kanban move TASK-004 human_review
     alicerce kanban approve TASK-004 --reviewer seu-nome --done
     ```
   - Caso um agente encontre dúvida ou bloqueio durante a implementação, ele deve escalar o card:
     ```bash
     alicerce kanban escalate TASK-004 --reason "Contrato da API diverge da spec"
     ```

---

## 2. Git Worktrees Isolados & Orquestração de Subagentes

Para trabalhar em tarefas paralelas (ou isolar subagentes sem sujar sua branch `main`), use **Git Worktrees** vinculados ao Kanban:

```bash
# 1. Cria a branch task/task-004 e uma pasta isolada em ../.alicerce-worktrees/
alicerce worktree start TASK-004

# 2. Liste todos os worktrees ativos
alicerce worktree list

# 3. Trabalhe na pasta isolada, faça commits na branch task/task-004
# 4. Ao finalizar (exige working tree limpo e passa automaticamente pelo gate pre-push):
alicerce worktree finish TASK-004 --remove

# Limpar referências órfãs quando necessário:
alicerce worktree clean
```

> Use a skill **`subagent-orchestrator`** para encadear os papéis `Researcher → Architect → TestDesigner → Developer → Reviewer → Auditor` dentro desse fluxo isolado.

---

## 3. Ponte Opcional com GitHub Issues (`sync-github`)

Por padrão, o Kanban é **100% local e offline**. Quando quiser espelhar o quadro nas Issues do GitHub usando a `gh` CLI já autenticada:

```bash
# 1. Sempre simule antes com --dry-run para ver o que seria criado/atualizado/importado
alicerce kanban sync-github --dry-run

# 2. Sincronização bidirecional (ou use --push / --pull)
alicerce kanban sync-github
```

- Cria e mantém labels idempotentes: `stage:<coluna>`, `priority:<alta|media|baixa>`, `size:<xs..xl>`.
- Fecha automaticamente a Issue vinculada quando o card vai para `done`.

---

## 4. Guia Prático de Economia de Tokens

Combine as 3 ferramentas nativas de economia de tokens do Alicerce v2.0:

1. **Micro-specs `.sdd` + `alicerce context --budget`**:
   Em vez de colar 10 arquivos de documentação no chat, crie uma micro-spec local e gere o pacote mínimo:
   ```bash
   alicerce sdd new core/gates.mjs
   alicerce context core/gates.mjs --budget 4000
   ```
2. **Compactador de saída estilo RTK (`alicerce compact -- <cmd>`)**:
   Testes e comandos Git longos costumam desperdiçar centenas de linhas no histórico da conversa. Envolva o comando com `compact`:
   ```bash
   alicerce compact -- node --test tests/*.test.mjs
   ```
   Quando os testes passam, o compactador descarta subtestes individuais verbosos e devolve apenas o resumo enxuto (tipicamente **60% a 90% menos tokens**), registrando a economia no `.alicerce/ledger.jsonl`.
3. **Conversa paralela para dúvidas (`teacher-mentor`)**:
   Use uma conversa separada para perguntar sobre o código em modo somente-leitura, preservando o contexto limpo da conversa de implementação.

---

## 5. Manual do Alicerce Studio Web (`alicerce studio`)

Inicie o painel visual local (escuta exclusivamente em `127.0.0.1` por segurança):

```bash
alicerce studio --port 4173
```

### As 4 Abas do Studio
1. **SDD, Features & Contexto**: edite os 5 blocos salvando diretamente em `docs/specs/00-spec.md`, crie pacotes por feature (EARS), rode `spec analyze` visualmente, calcule o **Context Pack** com medidor de budget e copie prompts prontos por harness.
2. **Kanban & Guardrails**: quadro de **6 colunas** com contadores `WIP (atual/limite)`, badges de tamanho (`XS..XL`), criação rápida de cards e botões **Aprovar** / **Escalar** integrados aos guardrails.
3. **Auditoria, Ledger & Guard**: semáforos dos 4 pilares, botão **Executar Auditoria Agora**, filtro de achados por severidade, visualização da cadeia SHA-256 do **Evidence Ledger** (com total de tokens economizados) e **Testador do Command Safety Guard**.
4. **Skills & Professor**: busca em tempo real nas **20 skills** + gerador de pergunta para o `/helpchat`.

### Endpoints da API REST Local (`/api/*`)
- `GET /api/overview` | `GET / POST /api/spec` | `GET /api/spec/analyze`
- `GET / POST /api/features` | `GET /api/features/:slug/verify`
- `GET /api/context?target=...&budget=...&feature=...`
- `GET /api/kanban` | `POST /api/kanban/tasks` | `PATCH / DELETE /api/kanban/tasks/:id`
- `POST /api/kanban/tasks/:id/approve` | `POST /api/kanban/tasks/:id/escalate`
- `GET /api/reports/latest` | `POST /api/gates/run`
- `GET /api/ledger` | `POST /api/guard/check` | `GET /api/worktrees` | `GET /api/skills`

---

## 6. Troubleshooting & FAQ

| Sintoma / Erro | Causa | Solução |
| :--- | :--- | :--- |
| `WIP limit atingido para "Em Progresso" (3/3)` | Você atingiu o limite máximo de tarefas simultâneas | Conclua ou mova uma tarefa em `in_progress` antes de iniciar outra (ou use `--force` em exceção). |
| `Autonomy Gate: tarefa possui tamanho "M" e exige revisão humana` | Tarefas `M`, `L` ou `XL` não podem pular direto para `done` | Mova para `human_review` e execute `alicerce kanban approve <ID> --done`. |
| `spec analyze` falha com `spec-open-clarification` | Existe `[NEEDS CLARIFICATION]`, `TBD` ou `???` nas specs | Ative `sdd-clarify`, responda às lacunas e remova os marcadores antes de implementar. |
| `compat-undocumented-env-var` | Código lê uma variável que falta em `.env.example` | Adicione `NOME_VAR=valor_placeholder` ao arquivo `.env.example`. |
| `.claude/skills` não virou symlink no Windows | Windows sem Developer Mode pode bloquear symlinks | Execute `alicerce sync-harnesses`; o Alicerce faz cópia espelhada idêntica automaticamente. |
| `Worktree possui alterações não commitadas` ao rodar `finish` | Há mudanças pendentes na pasta do worktree | Entre no worktree, faça `git add` + `git commit` (ou descarte) e rode `worktree finish` novamente. |
| `ledger verify` acusa hash inválido | O arquivo `.alicerce/ledger.jsonl` foi editado manualmente | Nunca edite o ledger à mão; se for ambiente de teste local, remova `.alicerce/ledger.jsonl` para reiniciar uma cadeia limpa. |
