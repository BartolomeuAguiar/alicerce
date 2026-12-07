import fs from 'node:fs';
import path from 'node:path';
import { validateHarnesses } from '../harnesses.mjs';
import { countBlockingFindings, loadIgnorePatterns, SEVERITY, walkFiles } from '../utils.mjs';

const BUILTIN_ENV_VARS = new Set([
  'NODE_ENV',
  'PATH',
  'HOME',
  'USER',
  'PWD',
  'SHELL',
  'TERM',
  'TZ',
  'CI',
  'PORT',
  'HOST',
  'ALICERCE_IN_TEST_RUNNER',
  'npm_package_version',
]);

const CODE_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.go']);

const HARDCODED_PATH_REGEX =
  /['"`](?:[A-Za-z]:\\\\Users\\\\[^\s'"`]+|\/Users\/[A-Za-z0-9._-]+\/[^\s'"`]+|\/home\/[A-Za-z0-9._-]+\/[^\s'"`]+)['"`]/; // alicerce-ignore-line

function parseMajorVersion(spec) {
  const m = String(spec || '').match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

function parseEnvExample(rootDir) {
  const envExamplePath = path.join(rootDir, '.env.example');
  if (!fs.existsSync(envExamplePath)) return { exists: false, keys: new Set() };
  const keys = new Set();
  const raw = fs.readFileSync(envExamplePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      keys.add(trimmed.slice(0, eq).trim());
    }
  }
  return { exists: true, keys };
}

function extractEnvUsages(content) {
  const found = new Set();
  const patterns = [
    /\bprocess\.env\.([A-Z][A-Z0-9_]{1,})/g,
    /\bimport\.meta\.env\.([A-Z][A-Z0-9_]{1,})/g,
    /\bos\.getenv\(\s*['"]([A-Z][A-Z0-9_]{1,})['"]/g,
    /\bos\.environ(?:\.get)?\[\s*['"]([A-Z][A-Z0-9_]{1,})['"]/g,
    /\bos\.Getenv\(\s*"([A-Z][A-Z0-9_]{1,})"/g,
  ];
  for (const rx of patterns) {
    let m;
    while ((m = rx.exec(content)) !== null) {
      found.add(m[1]);
    }
  }
  return found;
}

export function checkCompatibility(rootDir, detected = null) {
  const start = Date.now();
  const findings = [];
  const stacks = detected?.stacks || [];
  const manifests = detected?.manifests || {};

  // 1. Runtime & Engines
  if (stacks.includes('node') && manifests.packageJson) {
    const pkg = manifests.packageJson;
    const requiredNode = pkg.engines?.node;
    if (requiredNode) {
      const minMajor = parseMajorVersion(requiredNode);
      const currentMajor = parseMajorVersion(process.versions.node);
      if (minMajor && currentMajor && currentMajor < minMajor) {
        findings.push({
          severity: SEVERITY.HIGH,
          rule: 'compat-node-engine-mismatch',
          file: 'package.json',
          message: `Node.js ativo (${process.versions.node}) é inferior ao exigido em engines.node (${requiredNode}).`,
          remediation: 'Atualize o runtime Node.js ou ajuste engines.node.',
        });
      }
    } else {
      findings.push({
        severity: SEVERITY.INFO,
        rule: 'compat-missing-engines',
        file: 'package.json',
        message: 'Campo "engines.node" não especificado em package.json.',
        remediation: 'Defina "engines": { "node": ">=22.0.0" } para documentar compatibilidade.',
      });
    }

    // 2. Lockfile check (Node)
    const hasDeps =
      Object.keys(pkg.dependencies || {}).length > 0 ||
      Object.keys(pkg.devDependencies || {}).length > 0;
    const hasNodeLock = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'].some((f) =>
      fs.existsSync(path.join(rootDir, f))
    );
    if (hasDeps && !hasNodeLock) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'compat-missing-lockfile-node',
        file: 'package.json',
        message: 'Projeto possui dependências sem lockfile (package-lock.json / pnpm-lock.yaml / yarn.lock).',
        remediation: 'Gere e versione o lockfile para builds determinísticos.',
      });
    }
  }

  if (stacks.includes('go')) {
    const goModPath = path.join(rootDir, 'go.mod');
    const goModContent = fs.existsSync(goModPath) ? fs.readFileSync(goModPath, 'utf8') : '';
    if (goModContent.includes('require') && !fs.existsSync(path.join(rootDir, 'go.sum'))) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'compat-missing-go-sum',
        file: 'go.mod',
        message: 'go.mod possui dependências sem go.sum correspondente.',
        remediation: 'Execute "go mod tidy" e versione go.sum.',
      });
    }
  }

  // 3. Paridade .env.example & Cross-OS & HTML
  const envExample = parseEnvExample(rootDir);
  const usedEnvVars = new Map();
  const ignorePatterns = loadIgnorePatterns(rootDir);
  const files = walkFiles(rootDir, { ignorePatterns });

  for (const file of files) {
    const ext = path.extname(file.relPath).toLowerCase();
    let content;
    try {
      content = fs.readFileSync(file.fullPath, 'utf8');
    } catch {
      continue;
    }

    // Check CRLF/LF mix
    if (content.includes('\r\n') && /(^|[^\r])\n/.test(content)) {
      findings.push({
        severity: SEVERITY.INFO,
        rule: 'compat-mixed-eol',
        file: file.relPath,
        message: 'Arquivo mistura quebras de linha CRLF e LF.',
        remediation: 'Padronize para LF via .gitattributes ou editor.',
      });
    }

    if (CODE_EXTENSIONS.has(ext) && !file.relPath.startsWith('tests/')) {
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.includes('alicerce-ignore-line')) continue;
        if (HARDCODED_PATH_REGEX.test(line)) {
          findings.push({
            severity: SEVERITY.MEDIUM,
            rule: 'compat-hardcoded-user-path',
            file: file.relPath,
            line: i + 1,
            message: 'Caminho absoluto específico de usuário/SO encontrado no código.',
            remediation: 'Substitua por path.join / os.homedir() / caminho relativo ao projeto.',
          });
        }
      }

      for (const envVar of extractEnvUsages(content)) {
        if (BUILTIN_ENV_VARS.has(envVar) || envVar.startsWith('GITHUB_') || envVar.startsWith('NPM_')) {
          continue;
        }
        if (!usedEnvVars.has(envVar)) {
          usedEnvVars.set(envVar, file.relPath);
        }
      }
    }

    if (ext === '.html' && !file.relPath.startsWith('templates/') && !file.relPath.startsWith('tests/')) {
      if (!/<html[^>]*\blang=/i.test(content)) {
        findings.push({
          severity: SEVERITY.MEDIUM,
          rule: 'compat-html-missing-lang',
          file: file.relPath,
          message: 'Documento HTML sem atributo "lang" na tag <html>.',
          remediation: 'Defina <html lang="pt-BR"> (ou idioma apropriado) para acessibilidade e compatibilidade.',
        });
      }
      if (!/<meta[^>]*name=["']viewport["']/i.test(content)) {
        findings.push({
          severity: SEVERITY.MEDIUM,
          rule: 'compat-html-missing-viewport',
          file: file.relPath,
          message: 'Documento HTML sem <meta name="viewport"> para responsividade mobile.',
          remediation: 'Adicione <meta name="viewport" content="width=device-width, initial-scale=1.0">.',
        });
      }
    }
  }

  if (usedEnvVars.size > 0) {
    if (!envExample.exists) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'compat-missing-env-example',
        file: '.env.example',
        message: `Código referencia ${usedEnvVars.size} variável(is) de ambiente (${[...usedEnvVars.keys()].join(', ')}), mas .env.example não existe.`,
        remediation: 'Crie .env.example com valores placeholder para todas as variáveis.',
      });
    } else {
      for (const [envVar, firstFile] of usedEnvVars.entries()) {
        if (!envExample.keys.has(envVar)) {
          findings.push({
            severity: SEVERITY.MEDIUM,
            rule: 'compat-undocumented-env-var',
            file: '.env.example',
            message: `Variável "${envVar}" usada em ${firstFile} não está documentada em .env.example.`,
            remediation: `Adicione ${envVar}=... com valor de exemplo em .env.example.`,
          });
        }
      }
    }
  }

  // 4. Multi-Harness Compatibility
  const harnessReport = validateHarnesses(rootDir);
  findings.push(...harnessReport.findings);

  const blocking = countBlockingFindings(findings);
  return {
    name: 'compatibility',
    status: blocking > 0 ? 'fail' : 'pass',
    durationMs: Date.now() - start,
    harnesses: {
      skillsCount: harnessReport.skills.length,
      claudeSync: harnessReport.syncState,
    },
    findings,
  };
}
