import fs from 'node:fs';
import path from 'node:path';
import { runGate } from './gates.mjs';
import { loadKanban, updateTask } from './kanban.mjs';
import { appendLedgerEntry } from './ledger.mjs';
import { runTool } from './runner.mjs';
import { ensureDir, isGitRepo } from './utils.mjs';

function branchNameForTask(taskId) {
  const safe = String(taskId || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  return `task/${safe}`;
}

export function listWorktrees(rootDir) {
  if (!isGitRepo(rootDir)) return [];
  const res = runTool('git', ['worktree', 'list', '--porcelain'], { cwd: rootDir, timeoutMs: 10000 });
  if (res.status !== 0) return [];

  const blocks = res.stdout.trim().split(/\r?\n\r?\n/);
  const items = [];
  for (const block of blocks) {
    if (!block.trim()) continue;
    const item = { path: null, head: null, branch: null };
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('worktree ')) item.path = line.slice(9).trim();
      else if (line.startsWith('HEAD ')) item.head = line.slice(5).trim();
      else if (line.startsWith('branch ')) {
        item.branch = line.slice(7).trim().replace(/^refs\/heads\//, '');
      }
    }
    if (item.path) items.push(item);
  }
  return items;
}

export function startWorktree(rootDir, taskId, { base = 'HEAD', worktreesRoot = null } = {}) {
  const resolvedRoot = path.resolve(rootDir);
  if (!isGitRepo(resolvedRoot)) {
    throw new Error('O diretório alvo não é um repositório Git.');
  }

  const kanban = loadKanban(resolvedRoot);
  const task = kanban.tasks.find((t) => t.id === taskId);
  if (!task) {
    throw new Error(`Tarefa "${taskId}" não encontrada no Kanban.`);
  }

  const branch = branchNameForTask(taskId);
  const repoSlug = path.basename(resolvedRoot).replace(/[^a-zA-Z0-9_-]/g, '-');
  const wtBase = worktreesRoot
    ? path.resolve(worktreesRoot)
    : path.resolve(resolvedRoot, '..', '.alicerce-worktrees');
  ensureDir(wtBase);

  const wtPath = path.join(wtBase, `${repoSlug}-${taskId.toLowerCase()}`);

  const existing = listWorktrees(resolvedRoot).find((w) => w.branch === branch || w.path === wtPath);
  if (existing) {
    updateTask(resolvedRoot, taskId, { worktreeBranch: branch });
    return { created: false, taskId, branch, path: existing.path };
  }

  const branchExists =
    runTool('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
      cwd: resolvedRoot,
    }).status === 0;

  const args = branchExists
    ? ['worktree', 'add', wtPath, branch]
    : ['worktree', 'add', '-b', branch, wtPath, base];

  const res = runTool('git', args, { cwd: resolvedRoot, timeoutMs: 20000 });
  if (res.status !== 0) {
    throw new Error(`Falha ao criar worktree: ${(res.stderr || res.stdout).trim()}`);
  }

  updateTask(resolvedRoot, taskId, { worktreeBranch: branch });
  try {
    appendLedgerEntry(resolvedRoot, {
      type: 'worktree-start',
      status: 'pass',
      summary: `Worktree iniciado para ${taskId} (${branch})`,
      meta: { taskId, branch, path: wtPath },
    });
  } catch {
    // ignore
  }

  return { created: true, taskId, branch, path: wtPath };
}

export function finishWorktree(rootDir, taskId, { remove = false, skipGate = false } = {}) {
  const resolvedRoot = path.resolve(rootDir);
  if (!isGitRepo(resolvedRoot)) {
    throw new Error('O diretório alvo não é um repositório Git.');
  }

  const branch = branchNameForTask(taskId);
  const wt = listWorktrees(resolvedRoot).find((w) => w.branch === branch);
  if (!wt) {
    throw new Error(`Nenhum worktree ativo encontrado para a branch "${branch}".`);
  }

  const dirtyRes = runTool('git', ['status', '--porcelain'], { cwd: wt.path, timeoutMs: 10000 });
  const isDirty = Boolean(dirtyRes.stdout.trim());
  if (isDirty) {
    throw new Error(
      `Worktree "${wt.path}" possui alterações não commitadas. Faça commit ou descarte antes de finalizar.`
    );
  }

  let gateReport = null;
  if (!skipGate) {
    gateReport = runGate(wt.path, 'pre-push', { persist: false });
    if (gateReport.status !== 'pass') {
      throw new Error(
        `Gate pre-push falhou no worktree "${wt.path}" (CRITICAL=${gateReport.summary.critical}, HIGH=${gateReport.summary.high}).`
      );
    }
  }

  let removed = false;
  if (remove) {
    const rmRes = runTool('git', ['worktree', 'remove', wt.path], {
      cwd: resolvedRoot,
      timeoutMs: 15000,
    });
    if (rmRes.status !== 0) {
      throw new Error(`Falha ao remover worktree: ${(rmRes.stderr || rmRes.stdout).trim()}`);
    }
    removed = true;
    try {
      if (fs.existsSync(wt.path)) fs.rmSync(wt.path, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  try {
    appendLedgerEntry(resolvedRoot, {
      type: 'worktree-finish',
      status: 'pass',
      summary: `Worktree finalizado para ${taskId} (${branch}, removed=${removed})`,
      meta: { taskId, branch, removed },
    });
  } catch {
    // ignore
  }

  return {
    taskId,
    branch,
    path: wt.path,
    clean: true,
    gateStatus: gateReport ? gateReport.status : 'skipped',
    removed,
  };
}

export function cleanWorktrees(rootDir) {
  if (!isGitRepo(rootDir)) return { cleaned: false, reason: 'Não é um repositório Git.' };
  const res = runTool('git', ['worktree', 'prune'], { cwd: rootDir, timeoutMs: 10000 });
  return { cleaned: res.status === 0, output: (res.stdout || res.stderr).trim() };
}
