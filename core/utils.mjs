import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const SEVERITY = {
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  INFO: 'INFO',
};

const DEFAULT_IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  '.venv',
  'venv',
  '__pycache__',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.vite',
  '.dart_tool',
  '.pytest_cache',
  '.ruff_cache',
  'coverage',
  'target',
]);

const DEFAULT_IGNORE_PREFIXES = ['.alicerce/reports', '.alicerce/ledger.jsonl'];

export function toPosixPath(p) {
  return p.split(path.sep).join('/');
}

export function loadIgnorePatterns(rootDir) {
  const ignoreFile = path.join(rootDir, '.alicerceignore');
  const rawPatterns = [...DEFAULT_IGNORE_PREFIXES];

  if (fs.existsSync(ignoreFile)) {
    const content = fs.readFileSync(ignoreFile, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      rawPatterns.push(trimmed.replace(/\/+$/, ''));
    }
  }

  return rawPatterns;
}

export function matchesIgnorePattern(relPath, patterns) {
  const norm = toPosixPath(relPath).replace(/^\.\//, '');
  const parts = norm.split('/');

  for (const part of parts) {
    if (DEFAULT_IGNORE_DIRS.has(part)) return true;
  }

  for (const pattern of patterns) {
    const clean = pattern.replace(/^\//, '').replace(/\/+$/, '');
    if (!clean) continue;
    if (norm === clean || norm.startsWith(`${clean}/`)) return true;
    if (clean.includes('*')) {
      const escaped = clean
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '.*')
        .replace(/\*/g, '[^/]*');
      const regex = new RegExp(`^${escaped}$`);
      if (regex.test(norm)) return true;
    }
  }

  return false;
}

export function isProbablyBinary(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(4096);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    for (let i = 0; i < bytesRead; i++) {
      if (buf[i] === 0) return true;
    }
    return false;
  } catch {
    return true;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

export function walkFiles(rootDir, { maxSizeBytes = 1024 * 1024, ignorePatterns = null, includeHidden = true } = {}) {
  const patterns = ignorePatterns ?? loadIgnorePatterns(rootDir);
  const results = [];

  function walk(currentDir) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (!includeHidden && entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = toPosixPath(path.relative(rootDir, fullPath));

      if (matchesIgnorePattern(relPath, patterns)) continue;

      if (entry.isSymbolicLink()) {
        // Evita loops infinitos e ignora symlinks fora da árvore na varredura
        continue;
      }

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size > maxSizeBytes) continue;
          if (stat.size > 0 && isProbablyBinary(fullPath)) continue;
          results.push({ fullPath, relPath, size: stat.size });
        } catch {
          // ignore unreadable files
        }
      }
    }
  }

  walk(rootDir);
  return results.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

export function shannonEntropy(str) {
  if (!str || str.length === 0) return 0;
  const counts = new Map();
  for (const ch of str) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / str.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

export function isGitRepo(rootDir) {
  return fs.existsSync(path.join(rootDir, '.git'));
}

export function countBlockingFindings(findings = []) {
  return findings.filter(
    (f) => f.severity === SEVERITY.CRITICAL || f.severity === SEVERITY.HIGH
  ).length;
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function readJsonSafe(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJsonPretty(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export function sha256(input) {
  return crypto.createHash('sha256').update(input || '').digest('hex');
}

export function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(String(text).length / 4);
}
