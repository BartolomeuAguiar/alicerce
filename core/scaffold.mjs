import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectStacks } from './detector.mjs';
import { syncHarnesses } from './harnesses.mjs';
import { getDefaultKanban, kanbanFilePath, saveKanban } from './kanban.mjs';
import { ensureDir, isGitRepo } from './utils.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_SCAFFOLD_ROOT = path.resolve(__dirname, '..');

function writeIfMissing(targetPath, content, { force = false, mode = null, created = [], skipped = [] } = {}) {
  if (fs.existsSync(targetPath) && !force) {
    skipped.push(targetPath);
    return false;
  }
  ensureDir(path.dirname(targetPath));
  fs.writeFileSync(targetPath, content, 'utf8');
  if (mode !== null) {
    try {
      fs.chmodSync(targetPath, mode);
    } catch {
      // ignore on platforms without chmod
    }
  }
  created.push(targetPath);
  return true;
}

function copyFileIfMissing(srcPath, dstPath, { force = false, mode = null, created = [], skipped = [] } = {}) {
  if (!fs.existsSync(srcPath)) return false;
  const content = fs.readFileSync(srcPath, 'utf8');
  return writeIfMissing(dstPath, content, { force, mode, created, skipped });
}

function copyDirTree(srcDir, dstDir, options) {
  if (!fs.existsSync(srcDir)) return;
  ensureDir(dstDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dst = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirTree(src, dst, options);
    } else if (entry.isFile()) {
      copyFileIfMissing(src, dst, options);
    }
  }
}

export function buildGitignoreForStacks(stacks = []) {
  const sections = [
    `# Segredos e credenciais (nunca commitar)
.env
.env.*
*.env
!.env.example
!.env.sample
!.env.template
*.pem
*.key
*.p12
*.pfx
*.jks
certs/
credentials.json
*secret*key*

# Dados locais, bancos e logs
data/
*.db
*.sqlite
*.sqlite3
*.sqlite*
*.log
logs/
tmp/
*.tmp

# IDEs e Sistema Operacional
.vscode/
.idea/
.DS_Store
Thumbs.db
Desktop.ini
*.swp

# Relatórios e ledger locais do Alicerce
.alicerce/reports/
.alicerce/ledger.jsonl`,
  ];

  if (stacks.length === 0 || stacks.includes('node') || stacks.includes('typescript')) {
    sections.push(`# Node / JS / TS
node_modules/
dist/
build/
.next/
.nuxt/
.vite/
coverage/`);
  }

  if (stacks.length === 0 || stacks.includes('python')) {
    sections.push(`# Python
__pycache__/
*.py[cod]
.venv/
venv/
.pytest_cache/
.ruff_cache/`);
  }

  if (stacks.length === 0 || stacks.includes('go')) {
    sections.push(`# Go
bin/
*.exe
*.out
*.test
coverage.*`);
  }

  if (stacks.includes('flutter')) {
    sections.push(`# Flutter / Dart
.dart_tool/
.flutter-plugins*
**/ephemeral/
**/generated_plugins.cmake
**/GeneratedPluginRegistrant.*
**/Generated.xcconfig
*.iml`);
  }

  if (stacks.includes('rust')) {
    sections.push(`# Rust
target/`);
  }

  return `${sections.join('\n\n')}\n`;
}

export function initScaffold(
  targetDir,
  { scaffoldRoot = DEFAULT_SCAFFOLD_ROOT, force = false, installHooks = true } = {}
) {
  const resolvedTarget = path.resolve(targetDir);
  ensureDir(resolvedTarget);

  const created = [];
  const skipped = [];
  const opts = { force, created, skipped };

  const { stacks } = detectStacks(resolvedTarget);

  // 1. .gitignore adaptado às stacks detectadas + .alicerceignore
  writeIfMissing(path.join(resolvedTarget, '.gitignore'), buildGitignoreForStacks(stacks), opts);
  copyFileIfMissing(path.join(scaffoldRoot, '.alicerceignore'), path.join(resolvedTarget, '.alicerceignore'), opts);

  // 2. Contratos e regras multi-harness
  copyFileIfMissing(path.join(scaffoldRoot, 'AGENTS.md'), path.join(resolvedTarget, 'AGENTS.md'), opts);
  copyFileIfMissing(path.join(scaffoldRoot, 'CLAUDE.md'), path.join(resolvedTarget, 'CLAUDE.md'), opts);
  copyDirTree(path.join(scaffoldRoot, '.cursor'), path.join(resolvedTarget, '.cursor'), opts);
  copyDirTree(path.join(scaffoldRoot, '.agents'), path.join(resolvedTarget, '.agents'), opts);

  // 3. Templates SDD em docs/
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', 'constitution.template.md'),
    path.join(resolvedTarget, 'docs', 'constitution.md'),
    opts
  );
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', 'steering.template.md'),
    path.join(resolvedTarget, 'docs', 'steering.md'),
    opts
  );
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', '00-spec.template.md'),
    path.join(resolvedTarget, 'docs', 'specs', '00-spec.md'),
    opts
  );
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', '01-models.template.md'),
    path.join(resolvedTarget, 'docs', 'specs', '01-models.md'),
    opts
  );
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', '02-decision-history.template.md'),
    path.join(resolvedTarget, 'docs', 'specs', '02-decision-history.md'),
    opts
  );
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', 'adr.template.md'),
    path.join(resolvedTarget, 'docs', 'adr', '0000-template.md'),
    opts
  );
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', 'threat-model.template.md'),
    path.join(resolvedTarget, 'docs', 'security', 'threat-model.md'),
    opts
  );
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'docs', 'guided-qa.template.md'),
    path.join(resolvedTarget, 'docs', 'qa', 'guided-qa.md'),
    opts
  );

  // 4. Workflow GitHub Actions
  copyFileIfMissing(
    path.join(scaffoldRoot, 'templates', 'github', 'quality-gates.yml'),
    path.join(resolvedTarget, '.github', 'workflows', 'quality-gates.yml'),
    opts
  );

  // 5. Kanban inicial
  const kbFile = kanbanFilePath(resolvedTarget);
  if (!fs.existsSync(kbFile) || force) {
    saveKanban(resolvedTarget, getDefaultKanban(path.basename(resolvedTarget)));
    created.push(kbFile);
  } else {
    skipped.push(kbFile);
  }

  // 6. Sincronização multi-harness (.claude/skills)
  const harnessStatus = syncHarnesses(resolvedTarget, { checkOnly: false });

  // 7. Instalação de Git hooks se for um repositório Git
  let hooksInstalled = false;
  if (installHooks && isGitRepo(resolvedTarget)) {
    const hooksDir = path.join(resolvedTarget, '.git', 'hooks');
    ensureDir(hooksDir);
    copyFileIfMissing(
      path.join(scaffoldRoot, 'templates', 'hooks', 'pre-commit'),
      path.join(hooksDir, 'pre-commit'),
      { ...opts, mode: 0o755 }
    );
    copyFileIfMissing(
      path.join(scaffoldRoot, 'templates', 'hooks', 'pre-push'),
      path.join(hooksDir, 'pre-push'),
      { ...opts, mode: 0o755 }
    );
    copyFileIfMissing(
      path.join(scaffoldRoot, 'templates', 'hooks', 'post-commit'),
      path.join(hooksDir, 'post-commit'),
      { ...opts, mode: 0o755 }
    );
    hooksInstalled = true;
  }

  return {
    targetDir: resolvedTarget,
    stacks,
    created: created.map((p) => path.relative(resolvedTarget, p) || '.'),
    skipped: skipped.map((p) => path.relative(resolvedTarget, p) || '.'),
    hooksInstalled,
    harnesses: harnessStatus.syncState,
    skillsCount: harnessStatus.skills.length,
  };
}
