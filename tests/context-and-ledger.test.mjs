import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildContextPack, createMicroSpec } from '../core/context.mjs';
import { appendLedgerEntry, ledgerFilePath, verifyLedger } from '../core/ledger.mjs';
import { initScaffold } from '../core/scaffold.mjs';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-ctx-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Micro-Specs .sdd, Context Pack & Evidence Ledger SHA-256', () => {
  it('resolve herança de constitution, steering e micro-specs .sdd calculando budget', () => {
    const dir = makeTempDir();
    initScaffold(dir, { installHooks: false });

    fs.mkdirSync(path.join(dir, 'src', 'auth'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'auth', 'login.js'), 'export function login() {}\n');

    const dirSdd = createMicroSpec(dir, 'src');
    const fileSdd = createMicroSpec(dir, 'src/auth/login.js');
    assert.equal(dirSdd.created, true);
    assert.equal(fileSdd.created, true);
    assert.equal(dirSdd.path, 'src/module.sdd');
    assert.equal(fileSdd.path, 'src/auth/login.sdd');

    const pack = buildContextPack(dir, 'src/auth/login.js', { budget: 4000 });
    const paths = pack.sources.map((s) => s.path);
    assert.ok(paths.includes('docs/constitution.md'));
    assert.ok(paths.includes('docs/steering.md'));
    assert.ok(paths.includes('docs/specs/02-decision-history.md'));
    assert.ok(paths.includes('src/module.sdd'));
    assert.ok(paths.includes('src/auth/login.sdd'));
    assert.equal(pack.withinBudget, true);

    const tightPack = buildContextPack(dir, 'src/auth/login.js', { budget: 10 });
    assert.equal(tightPack.withinBudget, false);
    assert.ok(tightPack.overflowTokens > 0);
  });

  it('rejeita path traversal fora da raiz no buildContextPack', () => {
    const dir = makeTempDir();
    assert.throws(() => buildContextPack(dir, '../../etc/passwd'), /Acesso negado/);
  });

  it('mantém cadeia hash SHA-256 íntegra e detecta adulteração no ledger', () => {
    const dir = makeTempDir();
    const sampleFile = path.join(dir, 'artifact.txt');
    fs.writeFileSync(sampleFile, 'conteudo-original\n');

    appendLedgerEntry(dir, {
      type: 'compact',
      status: 'pass',
      summary: 'Compact 1',
      meta: { tokensSaved: 120 },
      artifactPaths: ['artifact.txt'],
    });
    appendLedgerEntry(dir, {
      type: 'gate',
      status: 'pass',
      summary: 'Gate all',
    });

    const ok = verifyLedger(dir);
    assert.equal(ok.valid, true);
    assert.equal(ok.totalEntries, 2);
    assert.equal(ok.tokensSavedTotal, 120);

    // Adultera 1 caractere do primeiro registro
    const ledgerPath = ledgerFilePath(dir);
    const tampered = fs.readFileSync(ledgerPath, 'utf8').replace('Compact 1', 'Compact X');
    fs.writeFileSync(ledgerPath, tampered, 'utf8');

    const corrupted = verifyLedger(dir);
    assert.equal(corrupted.valid, false);
    assert.ok(corrupted.errors.length >= 1);
  });
});
