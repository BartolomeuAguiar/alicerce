import fs from 'node:fs';
import path from 'node:path';
import { runTool } from '../runner.mjs';
import { countBlockingFindings, isGitRepo, SEVERITY } from '../utils.mjs';

const REQUIRED_BASE_RULES = [
  {
    id: 'env',
    severity: SEVERITY.CRITICAL,
    patterns: ['.env', '*.env'],
    description: 'Arquivos .env devem estar ignorados no .gitignore',
  },
  {
    id: 'keys',
    severity: SEVERITY.HIGH,
    patterns: ['*.pem', '*.key', '*.p12', '*.pfx'],
    description: 'Chaves privadas (*.pem / *.key) devem estar no .gitignore',
  },
  {
    id: 'logs-or-db',
    severity: SEVERITY.MEDIUM,
    patterns: ['*.log', 'logs/', '*.db', '*.sqlite', '*.sqlite*'],
    description: 'Logs e bancos locais (*.log, *.db, *.sqlite*) devem estar no .gitignore',
  },
  {
    id: 'os-junk',
    severity: SEVERITY.INFO,
    patterns: ['.DS_Store', 'Thumbs.db'],
    description: 'Arquivos de sistema (.DS_Store / Thumbs.db) recomendados no .gitignore',
  },
];

const STACK_RULES = {
  node: [
    {
      id: 'node-modules',
      severity: SEVERITY.HIGH,
      patterns: ['node_modules'],
      description: 'node_modules/ deve estar no .gitignore em projetos Node/JS/TS',
    },
  ],
  python: [
    {
      id: 'python-cache',
      severity: SEVERITY.HIGH,
      patterns: ['__pycache__', '*.py[cod]', '*.pyc'],
      description: '__pycache__/ e bytecode Python devem estar no .gitignore',
    },
    {
      id: 'python-venv',
      severity: SEVERITY.HIGH,
      patterns: ['.venv', 'venv'],
      description: 'Ambientes virtuais (.venv/ ou venv/) devem estar no .gitignore',
    },
  ],
  go: [
    {
      id: 'go-artifacts',
      severity: SEVERITY.MEDIUM,
      patterns: ['*.exe', '*.out', '*.test', 'coverage.'],
      description: 'Binários e artefatos de cobertura Go devem estar no .gitignore',
    },
  ],
  flutter: [
    {
      id: 'flutter-artifacts',
      severity: SEVERITY.HIGH,
      patterns: ['.dart_tool', 'build/'],
      description: '.dart_tool/ e build/ devem estar no .gitignore em projetos Flutter/Dart',
    },
  ],
  rust: [
    {
      id: 'rust-target',
      severity: SEVERITY.HIGH,
      patterns: ['target/'],
      description: 'target/ deve estar no .gitignore em projetos Rust',
    },
  ],
};

const TRACKED_FORBIDDEN = [
  /^\.env$/i,
  /^\.env\.(?!example$|sample$|template$|dist$).+/i,
  /\.(pem|key|p12|pfx|jks)$/i,
  /(^|\/)node_modules\//,
  /(^|\/)__pycache__\//,
  /(^|\/)\.venv\//,
  /\.(db|sqlite|sqlite3)$/i,
];

function hasAnyPattern(lines, patterns) {
  return lines.some((line) => patterns.some((p) => line.includes(p)));
}

export function checkGitignore(rootDir, detected = null) {
  const start = Date.now();
  const findings = [];
  const gitignorePath = path.join(rootDir, '.gitignore');

  if (!fs.existsSync(gitignorePath)) {
    findings.push({
      severity: SEVERITY.CRITICAL,
      rule: 'gitignore-missing',
      file: '.gitignore',
      message: 'Arquivo .gitignore obrigatório não encontrado na raiz do projeto.',
      remediation: 'Crie o .gitignore na raiz (ou execute "alicerce init .") antes de qualquer commit.',
    });

    return {
      name: 'gitignore',
      status: 'fail',
      durationMs: Date.now() - start,
      findings,
    };
  }

  const raw = fs.readFileSync(gitignorePath, 'utf8');
  const activeLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('!'));

  for (const rule of REQUIRED_BASE_RULES) {
    if (!hasAnyPattern(activeLines, rule.patterns)) {
      findings.push({
        severity: rule.severity,
        rule: `gitignore-missing-${rule.id}`,
        file: '.gitignore',
        message: rule.description,
        remediation: `Adicione um dos padrões (${rule.patterns.join(', ')}) ao .gitignore.`,
      });
    }
  }

  const stacks = detected?.stacks || [];
  for (const stack of stacks) {
    const rules = STACK_RULES[stack] || [];
    for (const rule of rules) {
      if (!hasAnyPattern(activeLines, rule.patterns)) {
        findings.push({
          severity: rule.severity,
          rule: `gitignore-missing-${rule.id}`,
          file: '.gitignore',
          message: rule.description,
          remediation: `Adicione (${rule.patterns.join(', ')}) ao .gitignore.`,
        });
      }
    }
  }

  if (isGitRepo(rootDir)) {
    const res = runTool('git', ['ls-files'], { cwd: rootDir, timeoutMs: 10000 });
    if (res.status === 0) {
      const tracked = res.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      for (const rel of tracked) {
        if (TRACKED_FORBIDDEN.some((rx) => rx.test(rel))) {
          findings.push({
            severity: SEVERITY.CRITICAL,
            rule: 'gitignore-tracked-forbidden',
            file: rel,
            message: `Arquivo indevido "${rel}" está rastreado pelo Git.`,
            remediation: `Remova do índice com "git rm --cached ${rel}" e garanta que está no .gitignore.`,
          });
        }
      }
    }
  }

  const blocking = countBlockingFindings(findings);
  return {
    name: 'gitignore',
    status: blocking > 0 ? 'fail' : 'pass',
    durationMs: Date.now() - start,
    findings,
  };
}
