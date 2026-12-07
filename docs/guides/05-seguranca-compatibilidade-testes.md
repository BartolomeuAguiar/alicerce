# Guia 05 — Segurança, Compatibilidade, Testes e CI/CD

O **Alicerce v2.0** implementa defesa em profundidade equilibrada: verificações locais determinísticas e instantâneas (custo zero de tokens) combinadas com varreduras profundas no GitHub Actions CI.

---

## 1. Pilar de Segredos (`alicerce check secrets`)

### O que é bloqueado
- **Arquivos sensíveis** em stage ou rastreados: `.env`, `.env.local`, `.env.production`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `id_rsa`, `id_ed25519`, `credentials.json`.
  - Exceções permitidas explicitamente: `.env.example`, `.env.sample`, `.env.template`, `.env.dist`.
- **Padrões curados de credenciais**: prefixos AWS (`AKIA...`), tokens GitHub (`ghp_...`, `github_pat_...`), chaves OpenAI/Anthropic (`sk-...`), Google API Keys (`AIza...`), Stripe Live (`sk_live_...`), Slack (`xox...`), cabeçalhos de chave privada PEM e connection strings com senha embutida (`postgres://USER:PASS@host`).
- **Alta entropia de Shannon (>= 4.2)**: atribuições suspeitas em variáveis como `API_KEY`, `SECRET`, `ACCESS_TOKEN`, `PRIVATE_KEY`, `PASSWORD` com valores >= 20 caracteres (placeholders como `example`, `changeme`, `your_`, `placeholder` são ignorados).

### Gerenciando Falsos Positivos com Segurança
1. **Fixtures de teste**: prefira montar strings sintéticas dinamicamente no código de teste ou liste pastas exclusivas de fixture no arquivo `.alicerceignore`.
2. **Linha específica justificada**: adicione o comentário `alicerce-ignore-line` apenas em definições de regex/mensagens de auditoria onde o padrão precisa existir no código-fonte.

### Se um Segredo Foi Rastreado no Git
1. Garanta o padrão no `.gitignore`.
2. Remova apenas do índice do Git mantendo seu arquivo local:
   ```bash
   git rm --cached .env
   ```
3. **Se já houve commit/push anterior**: considere a chave comprometida e **rotacione a credencial imediatamente** no provedor.

---

## 2. Política Obrigatória de `.gitignore` (`alicerce check gitignore`)

Todo projeto deve possuir `.gitignore` na raiz antes do primeiro commit cobrindo:
- **Segredos**: `.env`, `*.pem`, `*.key`, `*.p12`, `*.pfx` (preservando `!.env.example`).
- **Dados e logs locais**: `*.log`, `logs/`, `data/`, `*.db`, `*.sqlite*`.
- **Sistema operacional / IDEs**: `.DS_Store`, `Thumbs.db`, `.vscode/`, `.idea/`.
- **Caches por stack detectada**: `node_modules/` (Node), `__pycache__/`, `*.py[cod]`, `.venv/` (Python), `*.exe`, `*.out` (Go), `.dart_tool/` (Flutter), `target/` (Rust).
- **Artefatos locais do Alicerce**: `.alicerce/reports/` e `.alicerce/ledger.jsonl`.

Além disso, o check roda `git ls-files` para acusar falha `CRITICAL` se algum arquivo proibido já tiver entrado no histórico do Git.

---

## 3. Segurança Estática Local & Supply Chain (`alicerce check security`)

### Regras SAST Locais Multi-Stack
- **JavaScript / TypeScript**: detecta `eval()`, `new Function()`, `innerHTML =`, `dangerouslySetInnerHTML`, TLS desabilitado (`rejectUnauthorized` falso) e `child_process` `exec()` com template string interpolada.
- **Python**: detecta `subprocess` com shell habilitado, `pickle.load(s)`, `yaml.load()` sem `SafeLoader` e verificação TLS desativada (`verify` falso).
- **Go**: detecta `InsecureSkipVerify` habilitado e `db.Query`/`Exec` com concatenação `fmt.Sprintf`.

### Auditoria de Dependências & Varredura `--deep`
- Executa automaticamente `npm audit --audit-level=high` (quando houver `package-lock.json` e dependências reais), `pip-audit` (Python) e `govulncheck ./...` (Go) caso instalados no ambiente.
- Com a flag `--deep`, executa também `semgrep --config auto` localmente quando `semgrep` estiver disponível no `PATH`.

---

## 4. Matriz de Compatibilidade (`alicerce check compat`)

Verifica 5 dimensões antes de o projeto quebrar em outra máquina:
1. **Runtime & Engines**: compara `engines.node` no `package.json` contra o Node.js em execução.
2. **Reprodutibilidade (Lockfiles)**: alerta caso existam dependências declaradas sem `package-lock.json` / `pnpm-lock.yaml` / `yarn.lock` ou `go.sum`.
3. **Paridade `.env.example`**: extrai variáveis lidas no código (`process.env.X`, `import.meta.env.X`, `os.getenv`, `os.environ`, `os.Getenv`) e garante que todas estejam documentadas no `.env.example`.
4. **Portabilidade Cross-OS & Web**: detecta caminhos absolutos locais (`C:\Users\...`, `/Users/...`, `/home/...`), mistura CRLF/LF no mesmo arquivo e exige `<html lang="...">` + `<meta name="viewport">` em páginas HTML.
5. **Integridade Multi-Harness**: valida `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc`, frontmatter das 20 skills e sincronia de `.claude/skills`.

---

## 5. Suíte Unificada de Testes (`alicerce check tests`)

Detecta e executa automaticamente os verificadores da(s) stack(s) do projeto:
- **Node / TypeScript**: `tsc --noEmit` (se `tsconfig.json` e `tsc`), `eslint .` (se configurado) e `npm test`.
- **Python**: `ruff check .` e `pytest -q`.
- **Go**: `go vet ./...` e `go test ./...`.
- **Guard anti-recursão**: injeta `ALICERCE_IN_TEST_RUNNER=1` para que testes de integração da própria CLI não entrem em loop infinito.

---

## 6. Command Safety Guard (`alicerce guard`) e Evidence Ledger SHA-256

- **Guard (`BLOCK`)**: impede remoção recursiva crítica (`rm -rf /`, `~`, `$HOME`, `.git`), execução remota (`curl ... | bash`), `git push --force` direto em `main`/`master`, leitura/exfiltração de `.env` real ou chaves SSH (`~/.ssh/id_rsa`), `chmod 777` e `base64 -d | sh`.
- **Guard (`WARN`)**: sinaliza risco antes de rodar `git reset --hard`, `git checkout -- .` e `docker system prune -a`.
- **Evidence Ledger**: toda execução de `alicerce gate`, `alicerce compact` e `alicerce feature verify` grava um registro encadeado em `.alicerce/ledger.jsonl` (`prevHash` → `entryHash` SHA-256). Use `alicerce ledger verify` para auditar integridade.

---

## 7. Git Hooks Locais e GitHub Actions CI

### Hooks Instalados pelo `alicerce init`
- **`.git/hooks/pre-commit`** (~110 ms): roda `alicerce gate pre-commit` (`secrets --staged` + `gitignore`). Bloqueia instantaneamente commits com `.env` ou chaves.
- **`.git/hooks/pre-push`**: roda `alicerce gate pre-push` (`secrets` + `gitignore` + `compat` + `tests`) antes de subir código para o remoto.

### Pipeline CI (`.github/workflows/quality-gates.yml`)
Configurado com permissão mínima (`contents: read`) e 3 jobs:
1. **`core-gates`**: roda `doctor`, `sync-harnesses --check` e `gate all`.
2. **`deep-security`**: roda **Gitleaks** (histórico Git completo), **Semgrep** (`p/owasp-top-ten` + `p/security-audit`) e **Trivy** (vulnerabilidades `HIGH,CRITICAL`).
3. **`e2e-and-a11y`**: detecta `playwright.config.*` e executa os testes E2E/acessibilidade no Chromium quando presentes.
