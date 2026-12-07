import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkSecrets } from '../core/checks/secrets.mjs';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-secrets-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('checkSecrets', () => {
  it('aprova repositório limpo com .env.example e placeholders', () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, '.env.example'),
      'API_KEY=your_api_key_here_example\nPORT=3000\n'
    );
    fs.writeFileSync(
      path.join(dir, 'app.js'),
      'export const port = process.env.PORT || 3000;\n'
    );

    const res = checkSecrets(dir);
    assert.equal(res.status, 'pass');
    assert.equal(res.findings.length, 0);
  });

  it('bloqueia arquivo .env real no repositório', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, '.env'), 'PORT=8080\n');

    const res = checkSecrets(dir);
    assert.equal(res.status, 'fail');
    assert.ok(res.findings.some((f) => f.rule === 'secrets-sensitive-file'));
  });

  it('detecta padrões sintéticos de AWS key, GitHub PAT, PEM e Postgres URI', () => {
    const dir = makeTempDir();
    const fakeAws = 'AKIA' + '1234567890ABCDEF';
    const fakeGh = 'ghp_' + 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8';
    const fakePem = '-----BEGIN RSA ' + 'PRIVATE KEY-----';
    const fakeDb = 'postgres://' + 'admin:s3cr3tP4ss!@db.example.com:5432/prod';

    fs.writeFileSync(
      path.join(dir, 'leak.js'),
      [
        `const a = "${fakeAws}";`,
        `const b = "${fakeGh}";`,
        `const c = "${fakePem}";`,
        `const d = "${fakeDb}";`,
      ].join('\n')
    );

    const res = checkSecrets(dir);
    assert.equal(res.status, 'fail');
    const rules = new Set(res.findings.map((f) => f.rule));
    assert.ok(rules.has('secrets-aws-access-key'));
    assert.ok(rules.has('secrets-github-token'));
    assert.ok(rules.has('secrets-private-key-block'));
    assert.ok(rules.has('secrets-db-url-with-password'));
  });
});
