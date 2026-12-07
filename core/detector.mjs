import fs from 'node:fs';
import path from 'node:path';
import { commandExists, getToolVersion } from './runner.mjs';
import { readJsonSafe } from './utils.mjs';

const TOOL_CHECKS = [
  ['git', ['--version']],
  ['node', ['--version']],
  ['npm', ['--version']],
  ['pnpm', ['--version']],
  ['yarn', ['--version']],
  ['python3', ['--version']],
  ['pytest', ['--version']],
  ['ruff', ['--version']],
  ['pip-audit', ['--version']],
  ['go', ['version']],
  ['govulncheck', ['-version']],
  ['eslint', ['--version']],
  ['tsc', ['--version']],
  ['semgrep', ['--version']],
  ['gitleaks', ['version']],
  ['trivy', ['--version']],
  ['playwright', ['--version']],
];

function existsAny(rootDir, candidates) {
  for (const rel of candidates) {
    const full = path.join(rootDir, rel);
    if (fs.existsSync(full)) return rel;
  }
  return null;
}

export function detectStacks(rootDir) {
  const stacks = [];
  const manifests = {};

  const pkgPath = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    stacks.push('node');
    manifests.packageJson = readJsonSafe(pkgPath, {});
  }

  const tsconfig = existsAny(rootDir, ['tsconfig.json', 'tsconfig.base.json']);
  if (tsconfig) {
    stacks.push('typescript');
    manifests.tsconfig = tsconfig;
  }

  const pyManifest = existsAny(rootDir, ['pyproject.toml', 'requirements.txt', 'setup.py']);
  if (pyManifest) {
    stacks.push('python');
    manifests.python = pyManifest;
  }

  if (fs.existsSync(path.join(rootDir, 'go.mod'))) {
    stacks.push('go');
    manifests.go = 'go.mod';
  }

  if (fs.existsSync(path.join(rootDir, 'pubspec.yaml'))) {
    stacks.push('flutter');
    manifests.flutter = 'pubspec.yaml';
  }

  if (fs.existsSync(path.join(rootDir, 'Cargo.toml'))) {
    stacks.push('rust');
    manifests.rust = 'Cargo.toml';
  }

  const htmlEntry = existsAny(rootDir, [
    'index.html',
    'public/index.html',
    'src/index.html',
    'studio/public/index.html',
  ]);
  if (htmlEntry) {
    stacks.push('web-static');
    manifests.web = htmlEntry;
  }

  const dockerFile = existsAny(rootDir, ['Dockerfile', 'docker-compose.yml', 'compose.yml']);
  if (dockerFile) {
    stacks.push('docker');
    manifests.docker = dockerFile;
  }

  return { stacks, manifests };
}

export function detectTools({ includeVersions = true } = {}) {
  const tools = {};
  for (const [name, args] of TOOL_CHECKS) {
    const installed = commandExists(name);
    tools[name] = {
      installed,
      version: installed && includeVersions ? getToolVersion(name, args) : null,
    };
  }
  return tools;
}

export function detectProject(rootDir, options = {}) {
  const { stacks, manifests } = detectStacks(rootDir);
  const tools = detectTools(options);
  return {
    rootDir,
    stacks,
    manifests,
    tools,
  };
}
