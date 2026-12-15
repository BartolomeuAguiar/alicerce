import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { initScaffold } from '../core/scaffold.mjs';
import { createStudioServer } from '../studio/server.mjs';

const tempDirs = [];
const servers = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-studio-'));
  tempDirs.push(dir);
  return dir;
}

function listenEphemeral(server) {
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

function rawGet(urlStr) {
  return new Promise((resolve, reject) => {
    const req = http.get(urlStr, (res) => {
      let body = '';
      res.on('data', (c) => {
        body += c;
      });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
  });
}

after(async () => {
  for (const s of servers) {
    await new Promise((r) => s.close(r));
  }
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Alicerce Studio API & Segurança', () => {
  it('atende overview, spec, kanban, skills, gates e bloqueia path traversal', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ name: 'studio-app', engines: { node: '>=22.0.0' } })
    );
    initScaffold(dir, { installHooks: false });

    const server = createStudioServer(dir);
    servers.push(server);
    const baseUrl = await listenEphemeral(server);

    // 1. HTML raiz + Headers de segurança
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(htmlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(htmlRes.headers.get('content-security-policy').includes("default-src 'self'"));

    // 2. Bloqueio de Path Traversal (usando http.get para não normalizar .. no cliente)
    const travRes = await rawGet(`${baseUrl}/../../package.json`);
    assert.ok(travRes.status === 403 || travRes.status === 404);

    // 3. Overview & Skills
    const ovRes = await fetch(`${baseUrl}/api/overview`);
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.equal(ov.harnesses.skillsCount, 20);

    const skillsRes = await fetch(`${baseUrl}/api/skills`);
    const skillsJson = await skillsRes.json();
    assert.equal(skillsJson.skills.length, 20);

    // 4. Spec POST -> grava docs/specs/00-spec.md + 01-models.md + summary + Decisions
    const specPost = await fetch(`${baseUrl}/api/spec`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'App Studio Test',
        blocks: {
          purposeAndPain: 'Resolver organização SDD sem improviso.',
          whatMustDo: 'Validar entradas na borda',
          whatMustNotDo: 'Sem painel admin na v1.',
        },
        requirements: [
          {
            id: 'REQ-01',
            category: 'RF',
            obligation: 'Obrigatório',
            priority: 'MUST',
            title: 'Cadastro principal',
            acceptance: 'Retorna 201',
          },
          {
            category: 'RF',
            obligation: 'Opcional',
            priority: 'SHOULD',
            title: 'Exportação CSV',
            acceptance: 'Gera CSV válido',
          },
        ],
      }),
    });
    assert.equal(specPost.status, 200);
    const specJson = await specPost.json();
    assert.equal(specJson.spec.requirements[0].id, 'REQ-01');
    assert.equal(specJson.spec.requirements[1].id, 'REQ-02');
    assert.equal(specJson.summary.mandatoryCount, 1);
    assert.equal(specJson.summary.optionalCount, 1);
    assert.equal(specJson.summary.modelsPresent.complete, true);

    const specMd = fs.readFileSync(path.join(dir, 'docs', 'specs', '00-spec.md'), 'utf8');
    assert.ok(specMd.includes('Resolver organização SDD sem improviso.'));
    const modelsMd = fs.readFileSync(path.join(dir, 'docs', 'specs', '01-models.md'), 'utf8');
    assert.ok(modelsMd.includes('classDiagram'));
    assert.ok(modelsMd.includes('erDiagram'));
    assert.ok(modelsMd.includes('sequenceDiagram'));
    assert.ok(modelsMd.includes('stateDiagram-v2'));

    const proposeRes = await fetch(`${baseUrl}/api/spec/propose-models`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'App Studio Test',
        blocks: { audienceAndSuccess: 'Cliente, Gerente', whatMustDo: 'Criar pedidos' },
        requirements: [{ id: 'REQ-01', category: 'RF', title: 'Cadastrar pedidos' }],
      }),
    });
    assert.equal(proposeRes.status, 200);
    const proposed = await proposeRes.json();
    assert.ok(proposed.models.der.includes('erDiagram'));
    assert.ok(proposed.models.mer.includes('### Entidade:'));
    assert.ok(proposed.models.sequenceDiagram.includes('sequenceDiagram'));

    const decPost = await fetch(`${baseUrl}/api/decisions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'rejected',
        context: 'REQ-01',
        solution: 'Salvar tokens em localStorage',
        reason: 'Risco de XSS',
        alternative: 'Cookie HttpOnly',
      }),
    });
    assert.equal(decPost.status, 201);
    const histMd = fs.readFileSync(path.join(dir, 'docs', 'specs', '02-decision-history.md'), 'utf8');
    assert.ok(histMd.includes('Salvar tokens em localStorage'));

    const analyzeRes = await fetch(`${baseUrl}/api/spec/analyze`);
    assert.equal(analyzeRes.status, 200);
    assert.equal((await analyzeRes.json()).status, 'pass');

    // 5. Features EARS & Context Pack (+ path traversal block)
    const featCreate = await fetch(`${baseUrl}/api/features`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'billing-core', title: 'Billing' }),
    });
    assert.equal(featCreate.status, 201);
    const featList = await (await fetch(`${baseUrl}/api/features`)).json();
    assert.equal(featList.features.length, 1);

    const ctxOk = await fetch(`${baseUrl}/api/context?target=.&budget=4000`);
    assert.equal(ctxOk.status, 200);
    assert.equal((await ctxOk.json()).pack.withinBudget, true);

    const ctxTrav = await fetch(`${baseUrl}/api/context?target=../../etc/passwd`);
    assert.equal(ctxTrav.status, 403);

    // 6. Kanban v2 CRUD + Autonomy Gate Approve
    const createTaskRes = await fetch(`${baseUrl}/api/kanban/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Card Grande via API', priority: 'high', size: 'm', req: 'REQ-01' }),
    });
    assert.equal(createTaskRes.status, 201);
    const { task } = await createTaskRes.json();

    // Tentar mover direto para done sem approve deve ser bloqueado (400)
    const blockedPatch = await fetch(`${baseUrl}/api/kanban/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ column: 'done' }),
    });
    assert.equal(blockedPatch.status, 400);

    const approveRes = await fetch(`${baseUrl}/api/kanban/tasks/${task.id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewer: 'qa', moveToDone: true }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal((await approveRes.json()).task.column, 'done');

    const delRes = await fetch(`${baseUrl}/api/kanban/tasks/${task.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    // 7. Gate on-demand + Ledger + Guard
    const gateRes = await fetch(`${baseUrl}/api/gates/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: 'all' }),
    });
    assert.equal(gateRes.status, 200);
    const { report } = await gateRes.json();
    assert.equal(report.status, 'pass');

    const ledgerRes = await (await fetch(`${baseUrl}/api/ledger`)).json();
    assert.equal(ledgerRes.verification.valid, true);
    assert.ok(ledgerRes.entries.length >= 1);

    const guardRes = await (
      await fetch(`${baseUrl}/api/guard/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'rm -rf /' }),
      })
    ).json();
    assert.equal(guardRes.result.decision, 'BLOCK');
  });
});
