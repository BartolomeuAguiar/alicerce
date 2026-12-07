import fs from 'node:fs';
import path from 'node:path';
import { runTool } from '../runner.mjs';
import {
  countBlockingFindings,
  isGitRepo,
  loadIgnorePatterns,
  matchesIgnorePattern,
  SEVERITY,
  shannonEntropy,
  toPosixPath,
  walkFiles,
} from '../utils.mjs';

const ALLOWED_ENV_NAMES = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
  '.env.dist',
]);

const SENSITIVE_FILENAMES = [
  /^\.env(\..+)?$/i,
  /^credentials\.json$/i,
  /^id_rsa(?:\.pub)?$/i,
  /^id_ed25519(?:\.pub)?$/i,
  /\.(pem|key|p12|pfx|jks)$/i,
];

const SECRET_PATTERNS = [
  {
    id: 'aws-access-key',
    severity: SEVERITY.CRITICAL,
    description: 'Possível AWS Access Key ID exposta',
    regex: /\bAKIA[0-9A-Z]{16}\b/, // alicerce-ignore-line
  },
  {
    id: 'github-token',
    severity: SEVERITY.CRITICAL,
    description: 'Possível token GitHub exposto',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,})\b/, // alicerce-ignore-line
  },
  {
    id: 'openai-anthropic-key',
    severity: SEVERITY.CRITICAL,
    description: 'Possível chave de API OpenAI/Anthropic exposta',
    regex: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/, // alicerce-ignore-line
  },
  {
    id: 'google-api-key',
    severity: SEVERITY.HIGH,
    description: 'Possível Google API Key exposta',
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/, // alicerce-ignore-line
  },
  {
    id: 'stripe-live-key',
    severity: SEVERITY.CRITICAL,
    description: 'Possível Stripe Live Key exposta',
    regex: /\bsk_live_[0-9a-zA-Z]{24,}\b/, // alicerce-ignore-line
  },
  {
    id: 'slack-token',
    severity: SEVERITY.HIGH,
    description: 'Possível token Slack exposto',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/, // alicerce-ignore-line
  },
  {
    id: 'private-key-block',
    severity: SEVERITY.CRITICAL,
    description: 'Bloco de chave privada PEM detectado no código/repositório',
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/, // alicerce-ignore-line
  },
  {
    id: 'db-url-with-password',
    severity: SEVERITY.HIGH,
    description: 'Connection string com credencial embutida',
    regex: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s'"`]+:[^@\s'"`]{6,}@[^\s'"`]+/, // alicerce-ignore-line
  },
];

const ENTROPY_ASSIGNMENT =
  /\b([A-Z0-9_]*(?:API_KEY|SECRET|ACCESS_TOKEN|AUTH_TOKEN|PRIVATE_KEY|PASSWORD)[A-Z0-9_]*)\b\s*[:=]\s*['"]([A-Za-z0-9+/=_-]{20,})['"]/; // alicerce-ignore-line

const PLACEHOLDER_FRAGMENTS = [
  'example',
  'changeme',
  'placeholder',
  'your_',
  'seu_',
  'dummy',
  'xxxx',
  'test_',
  'fake_',
  'sample',
];

function isPlaceholder(val) {
  const lower = val.toLowerCase();
  if (lower.includes('${') || lower.includes('<')) return true;
  return PLACEHOLDER_FRAGMENTS.some((frag) => lower.includes(frag));
}

function isSensitiveFilename(relPath) {
  const base = path.basename(relPath);
  if (ALLOWED_ENV_NAMES.has(base.toLowerCase())) return false;
  return SENSITIVE_FILENAMES.some((rx) => rx.test(base));
}

function getStagedFiles(rootDir) {
  const res = runTool('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], {
    cwd: rootDir,
    timeoutMs: 10000,
  });
  if (res.status !== 0) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function getTrackedFiles(rootDir) {
  const res = runTool('git', ['ls-files'], { cwd: rootDir, timeoutMs: 10000 });
  if (res.status !== 0) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function checkSecrets(rootDir, { staged = false } = {}) {
  const start = Date.now();
  const findings = [];
  const ignorePatterns = loadIgnorePatterns(rootDir);
  const gitRepo = isGitRepo(rootDir);

  let filesToScan = [];

  if (staged && gitRepo) {
    const stagedList = getStagedFiles(rootDir);
    filesToScan = stagedList
      .filter((rel) => !matchesIgnorePattern(rel, ignorePatterns))
      .map((rel) => ({ relPath: toPosixPath(rel), fullPath: path.join(rootDir, rel) }));
  } else {
    const walked = walkFiles(rootDir, { ignorePatterns });
    const seen = new Set(walked.map((f) => f.relPath));
    filesToScan = [...walked];

    if (gitRepo) {
      for (const rel of getTrackedFiles(rootDir)) {
        const norm = toPosixPath(rel);
        if (seen.has(norm) || matchesIgnorePattern(norm, ignorePatterns)) continue;
        const fullPath = path.join(rootDir, rel);
        if (fs.existsSync(fullPath)) {
          filesToScan.push({ relPath: norm, fullPath });
        }
      }
    }
  }

  for (const file of filesToScan) {
    if (isSensitiveFilename(file.relPath)) {
      findings.push({
        severity: SEVERITY.CRITICAL,
        rule: 'secrets-sensitive-file',
        file: file.relPath,
        line: 1,
        message: `Arquivo sensível "${file.relPath}" não deve existir em stage ou no repositório.`,
        remediation: `Adicione ao .gitignore e remova com "git rm --cached ${file.relPath}".`,
      });
      continue;
    }

    let content;
    try {
      content = fs.readFileSync(file.fullPath, 'utf8');
    } catch {
      continue;
    }

    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes('alicerce-ignore-line')) continue;

      let matchedPattern = false;
      for (const pat of SECRET_PATTERNS) {
        if (pat.regex.test(line)) {
          findings.push({
            severity: pat.severity,
            rule: `secrets-${pat.id}`,
            file: file.relPath,
            line: i + 1,
            message: pat.description,
            remediation: 'Remova o segredo do código, mova para variável de ambiente (.env) e rotacione a credencial.',
          });
          matchedPattern = true;
          break;
        }
      }

      if (!matchedPattern) {
        const m = ENTROPY_ASSIGNMENT.exec(line);
        if (m) {
          const val = m[2];
          if (!isPlaceholder(val) && shannonEntropy(val) >= 4.2) {
            findings.push({
              severity: SEVERITY.HIGH,
              rule: 'secrets-high-entropy',
              file: file.relPath,
              line: i + 1,
              message: `Atribuição suspeita de alta entropia em "${m[1]}".`,
              remediation: 'Substitua por leitura de variável de ambiente e documente a chave em .env.example.',
            });
          }
        }
      }
    }
  }

  const blocking = countBlockingFindings(findings);
  return {
    name: 'secrets',
    status: blocking > 0 ? 'fail' : 'pass',
    durationMs: Date.now() - start,
    scannedFiles: filesToScan.length,
    findings,
  };
}
