import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, sha256, toPosixPath } from './utils.mjs';

export function ledgerFilePath(rootDir) {
  return path.join(rootDir, '.alicerce', 'ledger.jsonl');
}

function readRawLines(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function hashArtifacts(rootDir, artifactPaths = []) {
  const artifacts = {};
  for (const rel of artifactPaths) {
    if (!rel) continue;
    const full = path.resolve(rootDir, rel);
    if (full.startsWith(path.resolve(rootDir) + path.sep) && fs.existsSync(full)) {
      const stat = fs.statSync(full);
      if (stat.isFile()) {
        artifacts[toPosixPath(path.relative(rootDir, full))] = sha256(fs.readFileSync(full));
      }
    }
  }
  return artifacts;
}

export function appendLedgerEntry(
  rootDir,
  { type = 'event', status = 'info', summary = '', meta = {}, artifactPaths = [] } = {}
) {
  const filePath = ledgerFilePath(rootDir);
  ensureDir(path.dirname(filePath));

  const lines = readRawLines(filePath);
  let prevHash = 'GENESIS';
  if (lines.length > 0) {
    try {
      const last = JSON.parse(lines[lines.length - 1]);
      if (last && last.entryHash) {
        prevHash = last.entryHash;
      }
    } catch {
      prevHash = 'CORRUPTED_PREV';
    }
  }

  const baseEntry = {
    id: `EV-${String(lines.length + 1).padStart(4, '0')}`,
    timestamp: new Date().toISOString(),
    type,
    status,
    summary,
    meta,
    artifacts: hashArtifacts(rootDir, artifactPaths),
    prevHash,
  };

  const entryHash = sha256(JSON.stringify(baseEntry));
  const fullEntry = { ...baseEntry, entryHash };
  fs.appendFileSync(filePath, `${JSON.stringify(fullEntry)}\n`, 'utf8');
  return fullEntry;
}

export function readLedger(rootDir, { limit = 50 } = {}) {
  const lines = readRawLines(ledgerFilePath(rootDir));
  const parsed = [];
  for (const line of lines) {
    try {
      parsed.push(JSON.parse(line));
    } catch {
      parsed.push({ parseError: true, raw: line });
    }
  }
  if (limit > 0 && parsed.length > limit) {
    return parsed.slice(parsed.length - limit);
  }
  return parsed;
}

export function verifyLedger(rootDir) {
  const filePath = ledgerFilePath(rootDir);
  const lines = readRawLines(filePath);
  const errors = [];
  let expectedPrevHash = 'GENESIS';
  let tokensSavedTotal = 0;

  for (let i = 0; i < lines.length; i++) {
    let entry;
    try {
      entry = JSON.parse(lines[i]);
    } catch {
      errors.push({ line: i + 1, message: 'JSON inválido no registro do ledger.' });
      continue;
    }

    if (entry.prevHash !== expectedPrevHash) {
      errors.push({
        line: i + 1,
        id: entry.id,
        message: `Quebra de cadeia prevHash (esperado ${expectedPrevHash.slice(0, 12)}, obtido ${String(entry.prevHash).slice(0, 12)}).`,
      });
    }

    const { entryHash, ...withoutHash } = entry;
    const recomputed = sha256(JSON.stringify(withoutHash));
    if (entryHash !== recomputed) {
      errors.push({
        line: i + 1,
        id: entry.id,
        message: 'entryHash inválido — conteúdo do registro foi adulterado.',
      });
    }

    if (typeof entry.meta?.tokensSaved === 'number') {
      tokensSavedTotal += entry.meta.tokensSaved;
    }

    expectedPrevHash = entryHash || expectedPrevHash;
  }

  return {
    exists: fs.existsSync(filePath),
    valid: errors.length === 0,
    totalEntries: lines.length,
    tokensSavedTotal,
    headHash: expectedPrevHash,
    errors,
  };
}
