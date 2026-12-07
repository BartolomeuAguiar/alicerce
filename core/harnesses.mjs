import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, SEVERITY } from './utils.mjs';

export function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { frontmatter: null, body: content };
  }

  const rawYaml = match[1];
  const body = content.slice(match[0].length);
  const data = {};

  for (const line of rawYaml.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let val = trimmed.slice(colonIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    data[key] = val;
  }

  return { frontmatter: data, body };
}

export function listSkills(rootDir) {
  const skillsDir = path.join(rootDir, '.agents', 'skills');
  if (!fs.existsSync(skillsDir)) return [];

  const entries = fs.readdirSync(skillsDir, { withFileTypes: true });
  const skills = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(skillsDir, entry.name);
    const skillFile = path.join(skillDir, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      skills.push({
        folder: entry.name,
        name: null,
        description: null,
        valid: false,
        error: 'SKILL.md ausente',
        path: `.agents/skills/${entry.name}/SKILL.md`,
        body: '',
      });
      continue;
    }

    const raw = fs.readFileSync(skillFile, 'utf8');
    const { frontmatter, body } = parseFrontmatter(raw);
    const name = frontmatter?.name || null;
    const description = frontmatter?.description || null;
    const lineCount = raw.split(/\r?\n/).length;

    let error = null;
    if (!frontmatter) error = 'Frontmatter YAML ausente';
    else if (!name) error = 'Campo "name" ausente no frontmatter';
    else if (name !== entry.name) error = `Campo "name" (${name}) difere da pasta (${entry.name})`;
    else if (!/^[a-z0-9-]+$/.test(name)) error = 'Campo "name" deve usar apenas minúsculas, números e hífens';
    else if (!description || description.length < 10) error = 'Campo "description" ausente ou muito curto';

    skills.push({
      folder: entry.name,
      name,
      description,
      lineCount,
      valid: !error,
      error,
      path: `.agents/skills/${entry.name}/SKILL.md`,
      body: body.trim(),
    });
  }

  return skills.sort((a, b) => a.folder.localeCompare(b.folder));
}

function copyDirRecursive(srcDir, dstDir) {
  ensureDir(dstDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

export function checkClaudeSkillsSync(rootDir) {
  const canonicalDir = path.join(rootDir, '.agents', 'skills');
  const claudeSkillsPath = path.join(rootDir, '.claude', 'skills');

  if (!fs.existsSync(canonicalDir)) {
    return { synced: false, mode: 'missing-canonical', detail: '.agents/skills não existe' };
  }

  let lstat;
  try {
    lstat = fs.lstatSync(claudeSkillsPath);
  } catch {
    return { synced: false, mode: 'missing', detail: '.claude/skills ausente' };
  }

  if (lstat.isSymbolicLink()) {
    const resolvedTarget = path.resolve(path.dirname(claudeSkillsPath), fs.readlinkSync(claudeSkillsPath));
    const expectedTarget = path.resolve(canonicalDir);
    if (resolvedTarget === expectedTarget && fs.existsSync(claudeSkillsPath)) {
      return { synced: true, mode: 'symlink', detail: '.claude/skills -> ../.agents/skills' };
    }
    return {
      synced: false,
      mode: 'broken-symlink',
      detail: `Symlink aponta para ${resolvedTarget}, esperado ${expectedTarget}`,
    };
  }

  if (lstat.isDirectory()) {
    const canonicalEntries = fs.readdirSync(canonicalDir).sort();
    const mirrorEntries = fs.readdirSync(claudeSkillsPath).sort();
    if (JSON.stringify(canonicalEntries) !== JSON.stringify(mirrorEntries)) {
      return {
        synced: false,
        mode: 'stale-copy',
        detail: 'Lista de skills em .claude/skills difere de .agents/skills',
      };
    }
    for (const folder of canonicalEntries) {
      const a = path.join(canonicalDir, folder, 'SKILL.md');
      const b = path.join(claudeSkillsPath, folder, 'SKILL.md');
      if (!fs.existsSync(a) || !fs.existsSync(b) || fs.readFileSync(a, 'utf8') !== fs.readFileSync(b, 'utf8')) {
        return {
          synced: false,
          mode: 'stale-copy',
          detail: `Conteúdo divergente em .claude/skills/${folder}/SKILL.md`,
        };
      }
    }
    return { synced: true, mode: 'copy', detail: 'Cópia espelhada sincronizada' };
  }

  return { synced: false, mode: 'invalid', detail: '.claude/skills não é symlink nem diretório' };
}

export function validateHarnesses(rootDir) {
  const findings = [];
  const agentsPath = path.join(rootDir, 'AGENTS.md');
  const claudePath = path.join(rootDir, 'CLAUDE.md');
  const cursorDir = path.join(rootDir, '.cursor', 'rules');

  if (!fs.existsSync(agentsPath)) {
    findings.push({
      severity: SEVERITY.HIGH,
      rule: 'harness-agents-md-missing',
      file: 'AGENTS.md',
      message: 'AGENTS.md ausente na raiz do projeto.',
      remediation: 'Execute "alicerce init ." ou crie AGENTS.md com o contrato do repositório.',
    });
  } else {
    const raw = fs.readFileSync(agentsPath, 'utf8');
    const lines = raw.split(/\r?\n/).length;
    if (lines > 150) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'harness-agents-md-bloat',
        file: 'AGENTS.md',
        message: `AGENTS.md possui ${lines} linhas (recomendado <= 150 linhas para evitar diluição de contexto).`,
        remediation: 'Mova procedimentos longos para .agents/skills/ e mantenha AGENTS.md enxuto.',
      });
    }
  }

  if (!fs.existsSync(claudePath)) {
    findings.push({
      severity: SEVERITY.MEDIUM,
      rule: 'harness-claude-md-missing',
      file: 'CLAUDE.md',
      message: 'CLAUDE.md ausente para compatibilidade retroativa com Claude Code.',
      remediation: 'Crie CLAUDE.md referenciando @AGENTS.md.',
    });
  } else {
    const claudeRaw = fs.readFileSync(claudePath, 'utf8');
    if (!claudeRaw.includes('AGENTS.md')) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'harness-claude-md-drift',
        file: 'CLAUDE.md',
        message: 'CLAUDE.md não referencia AGENTS.md.',
        remediation: 'Inclua "@AGENTS.md" no CLAUDE.md para evitar divergência de regras.',
      });
    }
  }

  if (fs.existsSync(cursorDir)) {
    for (const file of fs.readdirSync(cursorDir)) {
      if (file.endsWith('.md')) {
        findings.push({
          severity: SEVERITY.MEDIUM,
          rule: 'harness-cursor-plain-md',
          file: `.cursor/rules/${file}`,
          message: 'Arquivo .md em .cursor/rules/ é ignorado pelo Cursor; regras devem usar extensão .mdc.',
          remediation: 'Renomeie para .mdc com frontmatter (description, globs, alwaysApply).',
        });
      } else if (file.endsWith('.mdc')) {
        const rawMdc = fs.readFileSync(path.join(cursorDir, file), 'utf8');
        const { frontmatter } = parseFrontmatter(rawMdc);
        if (!frontmatter || frontmatter.description === undefined) {
          findings.push({
            severity: SEVERITY.MEDIUM,
            rule: 'harness-cursor-mdc-frontmatter',
            file: `.cursor/rules/${file}`,
            message: 'Regra .mdc sem frontmatter YAML válido.',
            remediation: 'Adicione frontmatter com description, globs e alwaysApply.',
          });
        }
      }
    }
  }

  const skills = listSkills(rootDir);
  if (skills.length === 0) {
    findings.push({
      severity: SEVERITY.MEDIUM,
      rule: 'harness-skills-empty',
      file: '.agents/skills',
      message: 'Nenhuma skill encontrada em .agents/skills/.',
      remediation: 'Execute "alicerce init ." para instalar as skills padrão.',
    });
  }

  for (const skill of skills) {
    if (!skill.valid) {
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'harness-skill-invalid',
        file: skill.path,
        message: `Skill inválida (${skill.folder}): ${skill.error}.`,
        remediation: 'Corrija o frontmatter YAML (name idêntico à pasta e description obrigatória).',
      });
    }
  }

  const syncState = checkClaudeSkillsSync(rootDir);
  if (!syncState.synced) {
    findings.push({
      severity: SEVERITY.MEDIUM,
      rule: 'harness-claude-skills-unsynced',
      file: '.claude/skills',
      message: `Skills do Claude Code dessincronizadas (${syncState.detail}).`,
      remediation: 'Execute "alicerce sync-harnesses" para alinhar .claude/skills com .agents/skills.',
    });
  }

  return {
    skills,
    syncState,
    findings,
  };
}

export function syncHarnesses(rootDir, { checkOnly = false } = {}) {
  const canonicalDir = path.join(rootDir, '.agents', 'skills');
  const claudeDir = path.join(rootDir, '.claude');
  const claudeSkillsPath = path.join(claudeDir, 'skills');

  if (!checkOnly && fs.existsSync(canonicalDir)) {
    ensureDir(claudeDir);
    if (fs.existsSync(claudeSkillsPath) || fs.lstatSyncSafe?.(claudeSkillsPath)) {
      try {
        fs.rmSync(claudeSkillsPath, { recursive: true, force: true });
      } catch {
        // ignore
      }
    } else {
      try {
        if (fs.lstatSync(claudeSkillsPath)) {
          fs.rmSync(claudeSkillsPath, { recursive: true, force: true });
        }
      } catch {
        // not exists
      }
    }

    try {
      fs.symlinkSync('../.agents/skills', claudeSkillsPath, 'dir');
    } catch {
      copyDirRecursive(canonicalDir, claudeSkillsPath);
    }
  }

  return validateHarnesses(rootDir);
}
