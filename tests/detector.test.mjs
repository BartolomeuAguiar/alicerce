import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectStacks } from '../core/detector.mjs';

const tempDirs = [];

function makeTempDir(prefix = 'alicerce-detector-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('detectStacks', () => {
  it('detecta Node.js e TypeScript', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"app"}');
    fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{}');

    const res = detectStacks(dir);
    assert.ok(res.stacks.includes('node'));
    assert.ok(res.stacks.includes('typescript'));
  });

  it('detecta Python, Go, Web Estático e Docker juntos (multi-stack)', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'pyproject.toml'), '[project]\nname = "api"\n');
    fs.writeFileSync(path.join(dir, 'go.mod'), 'module example.com/svc\n\ngo 1.24\n');
    fs.writeFileSync(path.join(dir, 'index.html'), '<html lang="pt-BR"></html>');
    fs.writeFileSync(path.join(dir, 'Dockerfile'), 'FROM node:22-alpine\n');

    const res = detectStacks(dir);
    assert.deepEqual(
      res.stacks.sort(),
      ['docker', 'go', 'python', 'web-static'].sort()
    );
  });

  it('retorna lista vazia para diretório vazio', () => {
    const dir = makeTempDir();
    const res = detectStacks(dir);
    assert.deepEqual(res.stacks, []);
  });
});
