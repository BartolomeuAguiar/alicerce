import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkSecurity } from '../core/checks/security.mjs';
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

  it('gera 01-models.md e 02-decision-history.md no scaffold e calcula resumo Sommerville no analyzeSpecs', () => {
    const dir = makeTempDir();
    initScaffold(dir, { installHooks: false });

    assert.equal(fs.existsSync(path.join(dir, 'docs', 'specs', '01-models.md')), true);
    assert.equal(fs.existsSync(path.join(dir, 'docs', 'specs', '02-decision-history.md')), true);

    const specPath = path.join(dir, 'docs', 'specs', '00-spec.md');
    fs.writeFileSync(
      specPath,
      `# Spec Teste

### O que o Sistema DEVE Fazer
- Autenticar usuários via token
- Validar entradas na borda

### O que o Sistema NÃO Deve Fazer
- Sem painel multi-tenant na v1

| ID | Tipo | Obrigatoriedade | Requisito | Prioridade | Critério de Aceitação Verificável |
| :--- | :--- | :--- | :--- | :--- | :--- |
| REQ-01 | RF | Obrigatório | Login seguro | MUST | Dado token válido, retorna 200 |
| REQ-02 | RNF | Obrigatório | Latência < 200ms | MUST | P95 < 200ms |
| REQ-03 | RF | Opcional | Exportar CSV | SHOULD | Gera arquivo UTF-8 |
`,
      'utf8'
    );

    const report = analyzeSpecs(dir);
    assert.equal(report.summary.total, 3);
    assert.equal(report.summary.mandatoryCount, 2);
    assert.equal(report.summary.optionalCount, 1);
    assert.equal(report.summary.functionalCount, 2);
    assert.equal(report.summary.nonFunctionalCount, 1);
    assert.equal(report.summary.shouldDoCount, 2);
    assert.equal(report.summary.mustNotDoCount, 1);
    assert.equal(report.summary.modelsPresent.complete, true);
    assert.equal(report.summary.decisionHistoryExists, true);
  });

  it('detecta REQ duplicado, placeholder de template, novas regras SAST e workflow permissivo', () => {
    const dir = makeTempDir();
    initScaffold(dir, { installHooks: false });

    const specPath = path.join(dir, 'docs', 'specs', '00-spec.md');
    fs.writeFileSync(
      specPath,
      `# Spec
_Descreva a dor principal que motivou este sistema._
| REQ-01 | RF | Obrigatório | Item 1 | MUST | OK |
| REQ-01 | RF | Obrigatório | Item 2 | MUST | OK |
`,
      'utf8'
    );

    const specReport = analyzeSpecs(dir);
    assert.equal(specReport.status, 'fail');
    assert.ok(specReport.findings.some((f) => f.rule === 'spec-duplicate-req-id'));
    assert.ok(specReport.findings.some((f) => f.rule === 'spec-template-placeholder'));

    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'src', 'vuln.js'),
      [
        'const q = `SELECT * FROM users WHERE id = $' + '{userId}`;',
        'const token = Math.' + 'random().toString(36);',
      ].join('\n'),
      'utf8'
    );
    fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, '.github', 'workflows', 'ci.yml'),
      'permissions: write-all\nsteps:\n  - uses: actions/checkout@main\n',
      'utf8'
    );

    const secReport = checkSecurity(dir);
    assert.equal(secReport.status, 'fail');
    assert.ok(secReport.findings.some((f) => f.rule === 'sec-js-sql-interp'));
    assert.ok(secReport.findings.some((f) => f.rule === 'sec-js-weak-random-token'));
    assert.ok(secReport.findings.some((f) => f.rule === 'ci-broad-permissions'));
    assert.ok(secReport.findings.some((f) => f.rule === 'ci-unpinned-action-branch'));
  });
});

