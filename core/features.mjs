import fs from 'node:fs';
import path from 'node:path';
import { appendLedgerEntry } from './ledger.mjs';
import { DEFAULT_SCAFFOLD_ROOT } from './scaffold.mjs';
import { ensureDir, SEVERITY } from './utils.mjs';

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,60}$/;
const EARS_REGEX = /\b(?:WHEN|IF|WHILE|WHERE)\b.*\b(?:SHALL|DEVE)\b/i;
const CLARIFY_REGEX = /\[NEEDS CLARIFICATION[^\]]*\]|\bTBD\b|\?\?\?/gi;

export function validateFeatureSlug(slug) {
  if (!slug || !SLUG_REGEX.test(slug)) {
    throw new Error(
      `Slug de feature inválido "${slug}". Use apenas minúsculas, números e hífens (ex.: auth-oauth).`
    );
  }
  return slug;
}

function renderTemplate(templatePath, vars) {
  const raw = fs.readFileSync(templatePath, 'utf8');
  return raw
    .replaceAll('{{FEATURE_SLUG}}', vars.slug)
    .replaceAll('{{FEATURE_TITLE}}', vars.title)
    .replaceAll('{{REQ_PREFIX}}', vars.reqPrefix);
}

function titleFromSlug(slug) {
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function createFeature(
  rootDir,
  slug,
  { title = null, scaffoldRoot = DEFAULT_SCAFFOLD_ROOT, dryRun = false, force = false } = {}
) {
  validateFeatureSlug(slug);
  const resolvedRoot = path.resolve(rootDir);
  const featureDir = path.join(resolvedRoot, 'docs', 'specs', slug);
  const templatesDir = path.join(scaffoldRoot, 'templates', 'docs');

  const vars = {
    slug,
    title: title ? String(title).trim() : titleFromSlug(slug),
    reqPrefix: `REQ-${slug.toUpperCase()}`,
  };

  const mapping = [
    ['feature-requirements.template.md', 'requirements.md'],
    ['feature-design.template.md', 'design.md'],
    ['feature-tasks.template.md', 'tasks.md'],
  ];

  const planned = [];
  const created = [];
  const skipped = [];

  for (const [tplName, outName] of mapping) {
    const outPath = path.join(featureDir, outName);
    const relPath = path.relative(resolvedRoot, outPath);
    const exists = fs.existsSync(outPath);
    const action = exists && !force ? 'preserve' : 'create';

    planned.push({ path: relPath, action });

    if (!dryRun) {
      if (action === 'create') {
        ensureDir(featureDir);
        const content = renderTemplate(path.join(templatesDir, tplName), vars);
        fs.writeFileSync(outPath, content, 'utf8');
        created.push(relPath);
      } else {
        skipped.push(relPath);
      }
    }
  }

  return {
    dryRun,
    slug,
    title: vars.title,
    reqPrefix: vars.reqPrefix,
    featureDir: path.relative(resolvedRoot, featureDir),
    planned,
    created,
    skipped,
  };
}

function parseTaskCheckboxes(tasksRaw) {
  let total = 0;
  let completed = 0;
  for (const line of tasksRaw.split(/\r?\n/)) {
    if (/^\s*-\s+\[[xX]\]/.test(line)) {
      total++;
      completed++;
    } else if (/^\s*-\s+\[\s\]/.test(line)) {
      total++;
    }
  }
  return { total, completed };
}

export function verifyFeature(rootDir, slug, { persistLedger = true } = {}) {
  validateFeatureSlug(slug);
  const resolvedRoot = path.resolve(rootDir);
  const featureDir = path.join(resolvedRoot, 'docs', 'specs', slug);
  const findings = [];
  const artifactPaths = [];

  const reqFile = path.join(featureDir, 'requirements.md');
  const designFile = path.join(featureDir, 'design.md');
  const tasksFile = path.join(featureDir, 'tasks.md');

  for (const [label, full] of [
    ['requirements.md', reqFile],
    ['design.md', designFile],
    ['tasks.md', tasksFile],
  ]) {
    if (!fs.existsSync(full)) {
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'feature-missing-file',
        file: `docs/specs/${slug}/${label}`,
        message: `Arquivo obrigatório ${label} ausente na feature "${slug}".`,
      });
    } else {
      artifactPaths.push(`docs/specs/${slug}/${label}`);
    }
  }

  let earsCount = 0;
  let clarifications = 0;
  let checkboxes = { total: 0, completed: 0 };

  if (fs.existsSync(reqFile)) {
    const reqRaw = fs.readFileSync(reqFile, 'utf8');
    for (const line of reqRaw.split(/\r?\n/)) {
      if (EARS_REGEX.test(line)) earsCount++;
    }
    if (earsCount === 0) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'feature-no-ears-criteria',
        file: `docs/specs/${slug}/requirements.md`,
        message: 'Nenhum critério testável no formato EARS (WHEN/IF ... SHALL) encontrado.',
      });
    }
    const matches = reqRaw.match(CLARIFY_REGEX) || [];
    clarifications += matches.length;
  }

  if (fs.existsSync(designFile)) {
    const designRaw = fs.readFileSync(designFile, 'utf8');
    clarifications += (designRaw.match(CLARIFY_REGEX) || []).length;
  }

  if (clarifications > 0) {
    findings.push({
      severity: SEVERITY.HIGH,
      rule: 'feature-open-clarifications',
      file: `docs/specs/${slug}`,
      message: `Existem ${clarifications} marcador(es) de ambiguidade aberto(s) ([NEEDS CLARIFICATION]/TBD).`,
    });
  }

  if (fs.existsSync(tasksFile)) {
    checkboxes = parseTaskCheckboxes(fs.readFileSync(tasksFile, 'utf8'));
  }

  const blocking = findings.some(
    (f) => f.severity === SEVERITY.HIGH || f.severity === SEVERITY.CRITICAL
  );
  const status = blocking ? 'fail' : 'pass';

  if (persistLedger && artifactPaths.length > 0) {
    try {
      appendLedgerEntry(resolvedRoot, {
        type: 'feature-verify',
        status,
        summary: `Verify feature ${slug}: ${status} (EARS=${earsCount}, tasks=${checkboxes.completed}/${checkboxes.total})`,
        meta: { slug, earsCount, checkboxes, clarifications },
        artifactPaths,
      });
    } catch {
      // ignore if read-only
    }
  }

  return {
    slug,
    status,
    earsCount,
    clarifications,
    tasks: checkboxes,
    findings,
  };
}

export function listFeatures(rootDir) {
  const specsDir = path.join(path.resolve(rootDir), 'docs', 'specs');
  if (!fs.existsSync(specsDir)) return [];

  const features = [];
  for (const entry of fs.readdirSync(specsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const reqFile = path.join(specsDir, entry.name, 'requirements.md');
    if (!fs.existsSync(reqFile)) continue;
    const ver = verifyFeature(rootDir, entry.name, { persistLedger: false });
    features.push({
      slug: entry.name,
      status: ver.status,
      earsCount: ver.earsCount,
      clarifications: ver.clarifications,
      tasks: ver.tasks,
      percent: ver.tasks.total > 0 ? Math.round((ver.tasks.completed / ver.tasks.total) * 100) : 0,
    });
  }

  return features.sort((a, b) => a.slug.localeCompare(b.slug));
}
