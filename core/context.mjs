import fs from 'node:fs';
import path from 'node:path';
import { loadKanban } from './kanban.mjs';
import { ensureDir, estimateTokens, toPosixPath } from './utils.mjs';

export function resolveSafeTarget(rootDir, targetPath = '.') {
  const resolvedRoot = path.resolve(rootDir);
  const raw = String(targetPath || '.').trim();
  if (raw.includes('\0')) {
    throw new Error('Caminho inválido.');
  }
  const resolved = path.resolve(resolvedRoot, raw);
  if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Acesso negado fora da raiz do projeto: ${targetPath}`);
  }
  return resolved;
}

export function createMicroSpec(rootDir, targetPath, { force = false } = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = resolveSafeTarget(resolvedRoot, targetPath);

  let sddPath;
  let scopeName;

  const isExistingDir = fs.existsSync(resolvedTarget) && fs.statSync(resolvedTarget).isDirectory();
  if (isExistingDir || !path.extname(resolvedTarget)) {
    const dir = isExistingDir ? resolvedTarget : resolvedTarget;
    sddPath = path.join(dir, 'module.sdd');
    scopeName = toPosixPath(path.relative(resolvedRoot, dir)) || 'root';
  } else {
    const parsed = path.parse(resolvedTarget);
    sddPath = path.join(parsed.dir, `${parsed.name}.sdd`);
    scopeName = toPosixPath(path.relative(resolvedRoot, resolvedTarget));
  }

  const relSdd = toPosixPath(path.relative(resolvedRoot, sddPath));
  if (fs.existsSync(sddPath) && !force) {
    return { created: false, path: relSdd, reason: 'Arquivo .sdd já existe (use --force para sobrescrever).' };
  }

  ensureDir(path.dirname(sddPath));
  const content = `# Micro-Spec: ${scopeName}

## Intent
Qual responsabilidade única este módulo/arquivo cumpre dentro do sistema.

## Contract
- **Inputs**: parâmetros, tipos e validações na borda.
- **Outputs / Errors**: formato de retorno e erros explícitos.

## Boundaries
- O que NÃO pertence a este módulo (mantenha responsabilidades separadas).

## Invariants
- Regras que nunca podem ser violadas (segurança, compatibilidade, idempotência).

## Tests
- Caminho dos testes que validam este contrato.
`;
  fs.writeFileSync(sddPath, content, 'utf8');
  return { created: true, path: relSdd };
}

function collectMicroSpecsChain(rootDir, resolvedTarget) {
  const resolvedRoot = path.resolve(rootDir);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  const parts = rel && rel !== '.' ? rel.split(path.sep) : [];

  const candidates = [];
  let cursor = resolvedRoot;

  const rootModuleSdd = path.join(cursor, 'module.sdd');
  if (fs.existsSync(rootModuleSdd)) candidates.push(rootModuleSdd);

  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    const next = path.join(cursor, seg);
    const isLast = i === parts.length - 1;
    const isFile = isLast && fs.existsSync(next) && fs.statSync(next).isFile();

    if (isFile) {
      const parsed = path.parse(next);
      const sibling = path.join(parsed.dir, `${parsed.name}.sdd`);
      if (fs.existsSync(sibling)) candidates.push(sibling);
    } else {
      const modSdd = path.join(next, 'module.sdd');
      if (fs.existsSync(modSdd)) candidates.push(modSdd);
      cursor = next;
    }
  }

  return [...new Set(candidates)];
}

export function buildContextPack(
  rootDir,
  targetPath = '.',
  { feature = null, budget = 4000 } = {}
) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = resolveSafeTarget(resolvedRoot, targetPath);
  const sources = [];
  const seen = new Set();

  function addFileSource(kind, fullPath) {
    if (!fs.existsSync(fullPath) || seen.has(fullPath)) return;
    seen.add(fullPath);
    const content = fs.readFileSync(fullPath, 'utf8').trim();
    const rel = toPosixPath(path.relative(resolvedRoot, fullPath));
    sources.push({
      kind,
      path: rel,
      chars: content.length,
      tokensEst: estimateTokens(content),
      content,
    });
  }

  addFileSource('constitution', path.join(resolvedRoot, 'docs', 'constitution.md'));
  addFileSource('steering', path.join(resolvedRoot, 'docs', 'steering.md'));
  addFileSource('decision-history', path.join(resolvedRoot, 'docs', 'specs', '02-decision-history.md'));

  for (const sddFile of collectMicroSpecsChain(resolvedRoot, resolvedTarget)) {
    addFileSource('micro-spec', sddFile);
  }

  if (feature) {
    addFileSource('feature-requirements', path.join(resolvedRoot, 'docs', 'specs', feature, 'requirements.md'));
    addFileSource('feature-tasks', path.join(resolvedRoot, 'docs', 'specs', feature, 'tasks.md'));
  }

  const kanban = loadKanban(resolvedRoot);
  const openTasks = kanban.tasks
    .filter((t) => t.column !== 'done')
    .slice(0, 8)
    .map((t) => `- ${t.id} [${t.column}/${t.size || 's'}] ${t.title}`)
    .join('\n');

  if (openTasks) {
    sources.push({
      kind: 'kanban-active',
      path: '.alicerce/kanban.json',
      chars: openTasks.length,
      tokensEst: estimateTokens(openTasks),
      content: openTasks,
    });
  }

  const promptText = sources
    .map((s) => `### [${s.kind.toUpperCase()}] ${s.path}\n${s.content}`)
    .join('\n\n');

  const totalTokensEst = sources.reduce((acc, s) => acc + s.tokensEst, 0);
  const numericBudget = Number(budget) > 0 ? Number(budget) : 4000;

  return {
    target: toPosixPath(path.relative(resolvedRoot, resolvedTarget)) || '.',
    feature: feature || null,
    budget: numericBudget,
    totalTokensEst,
    withinBudget: totalTokensEst <= numericBudget,
    overflowTokens: Math.max(0, totalTokensEst - numericBudget),
    sources: sources.map(({ content: _omit, ...rest }) => rest),
    promptText,
  };
}
