import fs from 'node:fs';
import path from 'node:path';
import { runTool } from '../runner.mjs';
import { countBlockingFindings, loadIgnorePatterns, SEVERITY, walkFiles } from '../utils.mjs';

const CODE_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.go']);

const JS_SAST_RULES = [
  {
    id: 'js-eval',
    severity: SEVERITY.HIGH,
    regex: /\b(?:eval|Function)\s*\(/, // alicerce-ignore-line
    message: 'Uso de eval() ou new Function() cria risco de execução arbitrária de código.', // alicerce-ignore-line
    remediation: 'Substitua por parsing estruturado (JSON.parse) ou lógica explícita.',
  },
  {
    id: 'js-innerhtml',
    severity: SEVERITY.HIGH,
    regex: /\.innerHTML\s*=|dangerouslySetInnerHTML/, // alicerce-ignore-line
    message: 'Atribuição direta em innerHTML / dangerouslySetInnerHTML pode gerar XSS.', // alicerce-ignore-line
    remediation: 'Use textContent, criação segura de nós DOM ou sanitização confiável.',
  },
  {
    id: 'js-tls-disabled',
    severity: SEVERITY.CRITICAL,
    regex: /rejectUnauthorized\s*:\s*false/, // alicerce-ignore-line
    message: 'Verificação TLS desabilitada (rejectUnauthorized: false).', // alicerce-ignore-line
    remediation: 'Remova rejectUnauthorized: false e configure certificados confiáveis.', // alicerce-ignore-line
  },
  {
    id: 'js-exec-interp',
    severity: SEVERITY.HIGH,
    regex: /\bchild_process\b[\s\S]{0,40}\bexec\s*\(\s*`/, // alicerce-ignore-line
    message: 'Uso de exec() com interpolação de template string pode permitir command injection.',
    remediation: 'Use spawnSync/execFile com array de argumentos e shell: false.',
  },
  {
    id: 'js-sql-interp',
    severity: SEVERITY.HIGH,
    regex: /`\s*(?:SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{[^}]+\}/i, // alicerce-ignore-line
    message: 'Interpolação direta em query SQL via template literal expõe risco de SQL Injection.', // alicerce-ignore-line
    remediation: 'Use queries parametrizadas / prepared statements.',
  },
  {
    id: 'js-weak-random-token',
    severity: SEVERITY.MEDIUM,
    regex: /(?:token|secret|password|session|apiKey)\s*[:=][^;\n]*Math\.random\s*\(/i, // alicerce-ignore-line
    message: 'Uso de Math.random() para gerar segredo/token não é criptograficamente seguro.', // alicerce-ignore-line
    remediation: 'Use crypto.randomBytes() ou crypto.randomUUID().',
  },
];

const PY_SAST_RULES = [
  {
    id: 'py-shell-true',
    severity: SEVERITY.HIGH,
    regex: /subprocess\.[a-zA-Z_]+\([^)]*shell\s*=\s*True/, // alicerce-ignore-line
    message: 'subprocess com shell=True expõe risco de command injection.',
    remediation: 'Passe lista de argumentos com shell=False.',
  },
  {
    id: 'py-pickle',
    severity: SEVERITY.HIGH,
    regex: /\bpickle\.loads?\s*\(/, // alicerce-ignore-line
    message: 'pickle.load/loads permite execução arbitrária em dados não confiáveis.',
    remediation: 'Prefira JSON ou formato seguro sem desserialização arbitrária.',
  },
  {
    id: 'py-yaml-unsafe',
    severity: SEVERITY.HIGH,
    regex: /\byaml\.load\s*\((?![^)]*SafeLoader)/, // alicerce-ignore-line
    message: 'yaml.load() sem SafeLoader é vulnerável a execução de código.',
    remediation: 'Use yaml.safe_load().',
  },
  {
    id: 'py-tls-verify-false',
    severity: SEVERITY.CRITICAL,
    regex: /verify\s*=\s*False/, // alicerce-ignore-line
    message: 'Verificação de certificado TLS desabilitada (verify=False).',
    remediation: 'Mantenha verify=True.',
  },
];

const GO_SAST_RULES = [
  {
    id: 'go-tls-skip',
    severity: SEVERITY.CRITICAL,
    regex: /InsecureSkipVerify\s*:\s*true/, // alicerce-ignore-line
    message: 'TLS InsecureSkipVerify: true desativa validação de certificado.',
    remediation: 'Remova InsecureSkipVerify ou restrinja apenas a testes isolados.',
  },
  {
    id: 'go-sql-sprintf',
    severity: SEVERITY.HIGH,
    regex: /\.(?:Query|Exec)(?:Context)?\s*\(\s*(?:ctx\s*,\s*)?fmt\.Sprintf/, // alicerce-ignore-line
    message: 'Possível SQL Injection usando fmt.Sprintf direto em Query/Exec.',
    remediation: 'Use placeholders parametrizados ($1, ?).',
  },
];

function isCommentLine(line, ext) {
  const t = line.trim();
  if (!t) return true;
  if (ext === '.py') return t.startsWith('#');
  return t.startsWith('//') || t.startsWith('/*') || t.startsWith('*');
}

function rulesForExt(ext) {
  if (ext === '.py') return PY_SAST_RULES;
  if (ext === '.go') return GO_SAST_RULES;
  return JS_SAST_RULES;
}

function runDependencyAudit(rootDir, detected, findings) {
  const stacks = detected?.stacks || [];
  const tools = detected?.tools || {};

  if (stacks.includes('node')) {
    const pkg = detected.manifests?.packageJson || {};
    const hasDeps =
      Object.keys(pkg.dependencies || {}).length > 0 ||
      Object.keys(pkg.devDependencies || {}).length > 0;
    const hasLock = fs.existsSync(path.join(rootDir, 'package-lock.json'));

    if (hasDeps && hasLock && tools.npm?.installed) {
      const res = runTool('npm', ['audit', '--json', '--audit-level=high'], {
        cwd: rootDir,
        timeoutMs: 25000,
      });
      if (res.stdout.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(res.stdout);
          const vulnMeta = parsed?.metadata?.vulnerabilities || {};
          const crit = vulnMeta.critical || 0;
          const high = vulnMeta.high || 0;
          if (crit > 0 || high > 0) {
            findings.push({
              severity: crit > 0 ? SEVERITY.CRITICAL : SEVERITY.HIGH,
              rule: 'deps-npm-audit',
              file: 'package-lock.json',
              message: `npm audit encontrou ${crit} crítica(s) e ${high} alta(s).`,
              remediation: 'Execute "npm audit" e atualize os pacotes afetados.',
            });
          }
        } catch {
          findings.push({
            severity: SEVERITY.INFO,
            rule: 'deps-npm-audit-skipped',
            file: 'package-lock.json',
            message: 'Não foi possível interpretar o retorno do npm audit (possível ambiente offline).',
            remediation: 'Execute npm audit no CI ou com acesso de rede.',
          });
        }
      }
    }
  }

  if (stacks.includes('python') && tools['pip-audit']?.installed) {
    const res = runTool('pip-audit', ['-f', 'json'], { cwd: rootDir, timeoutMs: 25000 });
    if (res.status !== 0 && res.stdout.includes('vulns')) {
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'deps-pip-audit',
        file: detected.manifests?.python || 'requirements.txt',
        message: 'pip-audit reportou vulnerabilidades conhecidas em dependências Python.',
        remediation: 'Execute "pip-audit" e atualize os pacotes vulneráveis.',
      });
    }
  }

  if (stacks.includes('go') && tools.govulncheck?.installed) {
    const res = runTool('govulncheck', ['./...'], { cwd: rootDir, timeoutMs: 30000 });
    if (res.status !== 0) {
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'deps-govulncheck',
        file: 'go.mod',
        message: 'govulncheck detectou vulnerabilidades em módulos Go.',
        remediation: 'Execute "govulncheck ./..." para detalhes e atualização.',
      });
    }
  }
}

function auditGithubWorkflows(rootDir, findings) {
  const wfDir = path.join(rootDir, '.github', 'workflows');
  if (!fs.existsSync(wfDir)) return;
  for (const entry of fs.readdirSync(wfDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:ya?ml)$/i.test(entry.name)) continue;
    const rel = `.github/workflows/${entry.name}`;
    const raw = fs.readFileSync(path.join(wfDir, entry.name), 'utf8');
    if (/\bpermissions\s*:\s*write-all\b/i.test(raw)) {
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'ci-broad-permissions',
        file: rel,
        message: 'Workflow GitHub Actions usa "permissions: write-all".',
        remediation: 'Aplique menor privilégio (ex.: permissions: { contents: read }).',
      });
    }
    if (/uses:\s*[^\s]+@(?:main|master|HEAD)\b/i.test(raw)) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'ci-unpinned-action-branch',
        file: rel,
        message: 'Action de terceiro referenciada por branch mutável (@main/@master/@HEAD).',
        remediation: 'Fixe a versão por tag semântica ou SHA completo do commit.',
      });
    }
  }
}

export function checkSecurity(rootDir, detected = null, { deep = false } = {}) {
  const start = Date.now();
  const findings = [];
  const ignorePatterns = loadIgnorePatterns(rootDir);
  const files = walkFiles(rootDir, { ignorePatterns });

  let scannedCodeFiles = 0;

  for (const file of files) {
    const ext = path.extname(file.relPath).toLowerCase();
    if (!CODE_EXTENSIONS.has(ext)) continue;
    scannedCodeFiles++;

    let content;
    try {
      content = fs.readFileSync(file.fullPath, 'utf8');
    } catch {
      continue;
    }

    const rules = rulesForExt(ext);
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes('alicerce-ignore-line') || isCommentLine(line, ext)) continue;

      for (const rule of rules) {
        if (rule.regex.test(line)) {
          findings.push({
            severity: rule.severity,
            rule: `sec-${rule.id}`,
            file: file.relPath,
            line: i + 1,
            message: rule.message,
            remediation: rule.remediation,
          });
        }
      }
    }
  }

  auditGithubWorkflows(rootDir, findings);

  if (detected) {
    runDependencyAudit(rootDir, detected, findings);
  }

  if (deep && detected?.tools?.semgrep?.installed) {
    const res = runTool('semgrep', ['--config', 'auto', '--json', '--quiet', '.'], {
      cwd: rootDir,
      timeoutMs: 90000,
    });
    if (res.stdout.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(res.stdout);
        for (const item of parsed.results || []) {
          const sevRaw = String(item.extra?.severity || '').toUpperCase();
          const sev = sevRaw === 'ERROR' ? SEVERITY.HIGH : SEVERITY.MEDIUM;
          findings.push({
            severity: sev,
            rule: `semgrep-${item.check_id || 'finding'}`,
            file: item.path,
            line: item.start?.line || 1,
            message: item.extra?.message || 'Achado reportado pelo Semgrep.',
            remediation: 'Revise o alerta Semgrep e aplique correção recomendada.',
          });
        }
      } catch {
        // ignore parse issue
      }
    }
  }

  const blocking = countBlockingFindings(findings);
  return {
    name: 'security',
    status: blocking > 0 ? 'fail' : 'pass',
    durationMs: Date.now() - start,
    scannedFiles: scannedCodeFiles,
    findings,
  };
}
