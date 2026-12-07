import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCompatibility } from '../core/checks/compatibility.mjs';
import { detectStacks } from '../core/detector.mjs';
import { syncHarnesses } from '../core/harnesses.mjs';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-compat-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('checkCompatibility', () => {
  it('detecta variável de ambiente não documentada e path hardcoded cross-OS', () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ name: 'demo', engines: { node: '>=22.0.0' } })
    );
    fs.writeFileSync(path.join(dir, '.env.example'), 'OTHER_VAR=123\n');
    const fakeHardcodedPath = '/' + 'Users/dev/secret-project/file.txt';
    fs.writeFileSync(
      path.join(dir, 'index.js'),
      `const token = process.env.MY_MISSING_ENV_VAR;\nconst p = "${fakeHardcodedPath}";\n`
    );

    const detected = detectStacks(dir);
    const res = checkCompatibility(dir, detected);
    const rules = new Set(res.findings.map((f) => f.rule));
    assert.ok(rules.has('compat-undocumented-env-var'));
    assert.ok(rules.has('compat-hardcoded-user-path'));
  });

  it('valida frontmatter de skill inválida vs sincronizada', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), '# Contrato\n');
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '@AGENTS.md\n');

    const badSkillDir = path.join(dir, '.agents', 'skills', 'minha-skill');
    fs.mkdirSync(badSkillDir, { recursive: true });
    fs.writeFileSync(
      path.join(badSkillDir, 'SKILL.md'),
      '---\nname: outro-nome\ndescription: Skill com nome divergente da pasta\n---\n# Corpo\n'
    );

    const res1 = checkCompatibility(dir, { stacks: [], manifests: {} });
    assert.equal(res1.status, 'fail');
    assert.ok(res1.findings.some((f) => f.rule === 'harness-skill-invalid'));

    // Corrige nome e sincroniza .claude/skills
    fs.writeFileSync(
      path.join(badSkillDir, 'SKILL.md'),
      '---\nname: minha-skill\ndescription: Skill válida e sincronizada para teste\n---\n# Corpo\n'
    );
    syncHarnesses(dir);

    const res2 = checkCompatibility(dir, { stacks: [], manifests: {} });
    assert.equal(res2.status, 'pass');
    assert.equal(res2.harnesses.claudeSync.synced, true);
  });
});
