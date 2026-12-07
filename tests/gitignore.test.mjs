import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkGitignore } from '../core/checks/gitignore.mjs';
import { detectStacks } from '../core/detector.mjs';
import { runTool } from '../core/runner.mjs';
import { buildGitignoreForStacks } from '../core/scaffold.mjs';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-gitignore-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('checkGitignore', () => {
  it('falha quando .gitignore não existe', () => {
    const dir = makeTempDir();
    const res = checkGitignore(dir, { stacks: ['node'] });
    assert.equal(res.status, 'fail');
    assert.equal(res.findings[0].rule, 'gitignore-missing');
  });

  it('falha quando faltam regras críticas da stack detectada', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'package.json'), '{}');
    fs.writeFileSync(path.join(dir, '.gitignore'), '.DS_Store\n');

    const detected = detectStacks(dir);
    const res = checkGitignore(dir, detected);
    assert.equal(res.status, 'fail');
    const rules = new Set(res.findings.map((f) => f.rule));
    assert.ok(rules.has('gitignore-missing-env'));
    assert.ok(rules.has('gitignore-missing-node-modules'));
  });

  it('aprova .gitignore completo gerado para as stacks detectadas', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'package.json'), '{}');
    fs.writeFileSync(path.join(dir, 'pyproject.toml'), '[project]\nname="x"\n');

    const detected = detectStacks(dir);
    fs.writeFileSync(path.join(dir, '.gitignore'), buildGitignoreForStacks(detected.stacks));

    const res = checkGitignore(dir, detected);
    assert.equal(res.status, 'pass');
    assert.equal(res.findings.length, 0);
  });

  it('detecta arquivo .env rastreado no índice Git via git ls-files', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, '.gitignore'), buildGitignoreForStacks(['node']));
    fs.writeFileSync(path.join(dir, '.env'), 'DEBUG=1\n');

    runTool('git', ['init', '-b', 'main'], { cwd: dir });
    runTool('git', ['add', '-f', '.env'], { cwd: dir });

    const res = checkGitignore(dir, { stacks: ['node'] });
    assert.equal(res.status, 'fail');
    assert.ok(res.findings.some((f) => f.rule === 'gitignore-tracked-forbidden'));
  });
});
