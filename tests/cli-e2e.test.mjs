import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTool } from '../core/runner.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_PATH = path.resolve(__dirname, '..', 'bin', 'alicerce.mjs');

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-e2e-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('CLI E2E', () => {
  it('inicializa projeto Git, instala hooks, sincroniza harnesses e aprova doctor + gate all', () => {
    const dir = makeTempDir();
    runTool('git', ['init', '-b', 'main'], { cwd: dir });
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        name: 'app-teste',
        engines: { node: '>=22.0.0' },
        scripts: { test: 'node -e "process.exit(0)"' },
      })
    );

    const initRes = runTool('node', [CLI_PATH, 'init', dir, '--json'], { cwd: dir });
    assert.equal(initRes.status, 0, initRes.stderr);
    const initJson = JSON.parse(initRes.stdout);
    assert.equal(initJson.skillsCount, 20);
    assert.equal(initJson.hooksInstalled, true);
    assert.ok(fs.existsSync(path.join(dir, '.gitignore')));
    assert.ok(fs.existsSync(path.join(dir, 'AGENTS.md')));
    assert.ok(fs.existsSync(path.join(dir, 'CLAUDE.md')));
    assert.ok(fs.existsSync(path.join(dir, 'docs', 'constitution.md')));
    assert.ok(fs.existsSync(path.join(dir, 'docs', 'steering.md')));
    assert.ok(fs.existsSync(path.join(dir, '.git', 'hooks', 'pre-commit')));

    const docRes = runTool('node', [CLI_PATH, 'doctor', '--cwd', dir, '--json'], { cwd: dir });
    assert.equal(docRes.status, 0, docRes.stdout + docRes.stderr);
    const docJson = JSON.parse(docRes.stdout);
    assert.equal(docJson.status, 'pass');
    assert.equal(docJson.validSkills, 20);
    assert.equal(docJson.hasConstitution, true);

    const syncRes = runTool('node', [CLI_PATH, 'sync-harnesses', '--check', '--cwd', dir], {
      cwd: dir,
    });
    assert.equal(syncRes.status, 0);

    const addRes = runTool(
      'node',
      [CLI_PATH, 'kanban', 'add', '--title', 'Tarefa E2E', '--req', 'REQ-01', '--cwd', dir],
      { cwd: dir }
    );
    assert.equal(addRes.status, 0);
    const added = JSON.parse(addRes.stdout);
    assert.equal(added.title, 'Tarefa E2E');

    const moveRes = runTool(
      'node',
      [CLI_PATH, 'kanban', 'move', added.id, 'done', '--cwd', dir],
      { cwd: dir }
    );
    assert.equal(moveRes.status, 0);
    assert.equal(JSON.parse(moveRes.stdout).column, 'done');

    const gateRes = runTool('node', [CLI_PATH, 'gate', 'all', '--cwd', dir, '--json'], {
      cwd: dir,
    });
    assert.equal(gateRes.status, 0, gateRes.stdout + gateRes.stderr);
    const gateJson = JSON.parse(gateRes.stdout);
    assert.equal(gateJson.status, 'pass');
    assert.ok(fs.existsSync(path.join(dir, '.alicerce', 'reports', 'latest.json')));

    const ledgerRes = runTool('node', [CLI_PATH, 'ledger', 'verify', '--cwd', dir, '--json'], {
      cwd: dir,
    });
    assert.equal(ledgerRes.status, 0);
    assert.equal(JSON.parse(ledgerRes.stdout).valid, true);
  });
});
