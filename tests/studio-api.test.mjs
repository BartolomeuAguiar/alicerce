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
    assert.equal(ov.harnesses.skillsCount, 16);

    const skillsRes = await fetch(`${baseUrl}/api/skills`);
    const skillsJson = await skillsRes.json();
    assert.equal(skillsJson.skills.length, 16);

    // 4. Spec POST -> grava docs/specs/00-spec.md
    const specPost = await fetch(`${baseUrl}/api/spec`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'App Studio Test',
        blocks: {
          purposeAndPain: 'Resolver organização SDD sem improviso.',
          rulesAndNegativeScope: 'Sem painel admin na v1.',
        },
      }),
    });
    assert.equal(specPost.status, 200);
    const specMd = fs.readFileSync(path.join(dir, 'docs', 'specs', '00-spec.md'), 'utf8');
    assert.ok(specMd.includes('Resolver organização SDD sem improviso.'));

    // 5. Kanban CRUD
    const createTaskRes = await fetch(`${baseUrl}/api/kanban/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Card via API', priority: 'high', req: 'REQ-01' }),
    });
    assert.equal(createTaskRes.status, 201);
    const { task } = await createTaskRes.json();

    const patchRes = await fetch(`${baseUrl}/api/kanban/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ column: 'done' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).task.column, 'done');

    const delRes = await fetch(`${baseUrl}/api/kanban/tasks/${task.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    // 6. Gate on-demand via API
    const gateRes = await fetch(`${baseUrl}/api/gates/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: 'all' }),
    });
    assert.equal(gateRes.status, 200);
    const { report } = await gateRes.json();
    assert.equal(report.status, 'pass');
  });
});
