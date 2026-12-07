import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFeature, listFeatures, verifyFeature } from '../core/features.mjs';
import { addTask } from '../core/kanban.mjs';
import { initScaffold } from '../core/scaffold.mjs';
import { analyzeSpecs } from '../core/spec-analyzer.mjs';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-feat-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Features EARS & Spec Analyzer', () => {
  it('suporta --dry-run sem criar arquivos e cria feature válida com EARS', () => {
    const dir = makeTempDir();
    initScaffold(dir, { installHooks: false });

    const dry = createFeature(dir, 'auth-oauth', { dryRun: true });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.planned.length, 3);
    assert.equal(fs.existsSync(path.join(dir, 'docs', 'specs', 'auth-oauth', 'requirements.md')), false);

    const created = createFeature(dir, 'auth-oauth', { title: 'Login OAuth' });
    assert.equal(created.created.length, 3);

    const verification = verifyFeature(dir, 'auth-oauth');
    assert.equal(verification.status, 'pass');
    assert.ok(verification.earsCount >= 3);
    assert.equal(listFeatures(dir).length, 1);
  });

  it('detecta [NEEDS CLARIFICATION] como falha e identifica rastreabilidade REQ-xx', () => {
    const dir = makeTempDir();
    initScaffold(dir, { installHooks: false });
    createFeature(dir, 'pagamentos');

    const reqFile = path.join(dir, 'docs', 'specs', 'pagamentos', 'requirements.md');
    fs.appendFileSync(reqFile, '\n- [NEEDS CLARIFICATION: qual gateway será usado?]\n');

    const report1 = analyzeSpecs(dir);
    assert.equal(report1.status, 'fail');
    assert.ok(report1.ambiguitiesCount >= 1);
    assert.ok(report1.findings.some((f) => f.rule === 'spec-open-clarification'));

    // Remove a ambiguidade e vincula REQ-PAGAMENTOS-01 e REQ-PAGAMENTOS-02 no Kanban
    const cleanReq = fs.readFileSync(reqFile, 'utf8').replace(/- \[NEEDS CLARIFICATION[^\n]+\n/, '');
    fs.writeFileSync(reqFile, cleanReq, 'utf8');
    addTask(dir, { title: 'Implementar pagamento 1', req: 'REQ-PAGAMENTOS-01, REQ-PAGAMENTOS-02' });
    addTask(dir, { title: 'Tarefa com req órfão', req: 'REQ-INEXISTENTE-99' });

    const report2 = analyzeSpecs(dir);
    assert.equal(report2.status, 'pass');
    assert.equal(report2.ambiguitiesCount, 0);
    assert.ok(report2.findings.some((f) => f.rule === 'spec-orphan-task-req'));
  });
});
