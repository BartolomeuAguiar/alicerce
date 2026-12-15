import path from 'node:path';
import { runTool } from './runner.mjs';
import { readJsonSafe, writeJsonPretty } from './utils.mjs';

export const KANBAN_COLUMNS = ['backlog', 'spec', 'in_progress', 'verify', 'human_review', 'done'];
export const TASK_SIZES = ['xs', 's', 'm', 'l', 'xl'];

export const DEFAULT_POLICIES = {
  wipLimits: {
    backlog: 20,
    spec: 5,
    in_progress: 3,
    verify: 5,
    human_review: 5,
  },
  humanReviewSizes: ['m', 'l', 'xl'],
};

const COLUMN_LABELS = {
  backlog: 'Backlog',
  spec: 'Spec / Design',
  in_progress: 'Em Progresso',
  verify: 'Verificação',
  human_review: 'Revisão Humana',
  done: 'Concluído',
};

export function getColumnLabel(col) {
  return COLUMN_LABELS[col] || col;
}

function normalizeTask(t) {
  const size = TASK_SIZES.includes(String(t.size || '').toLowerCase())
    ? String(t.size).toLowerCase()
    : 's';
  return {
    ...t,
    size,
    blockedBy: Array.isArray(t.blockedBy) ? t.blockedBy.filter(Boolean) : [],
    reviewState: t.reviewState || 'none',
    githubIssue: t.githubIssue ?? null,
    worktreeBranch: t.worktreeBranch ?? null,
    reqIds: Array.isArray(t.reqIds) ? t.reqIds.filter(Boolean) : [],
  };
}

export function getDefaultKanban(projectName = 'projeto-sdd') {
  const now = new Date().toISOString();
  return {
    version: 2,
    projectName,
    updatedAt: now,
    columns: KANBAN_COLUMNS,
    policies: structuredClone(DEFAULT_POLICIES),
    tasks: [
      {
        id: 'TASK-001',
        title: 'Bootstrap e auditoria inicial de ambiente (.gitignore e hooks)',
        description: 'Rodar alicerce doctor, conferir .gitignore e sincronizar harnesses.',
        column: 'backlog',
        priority: 'high',
        size: 'xs',
        phase: 'bootstrap',
        reqIds: ['REQ-01'],
        blockedBy: [],
        reviewState: 'none',
        githubIssue: null,
        worktreeBranch: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'TASK-002',
        title: 'Especificação SDD nos 5 blocos (docs/specs/00-spec.md)',
        description: 'Preencher dor, público, regras + escopo negativo, prioridades MoSCoW e NFRs.',
        column: 'backlog',
        priority: 'high',
        size: 's',
        phase: 'spec',
        reqIds: ['REQ-01'],
        blockedBy: [],
        reviewState: 'none',
        githubIssue: null,
        worktreeBranch: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'TASK-003',
        title: 'Arquitetura KISS, ADR inicial e Threat Model STRIDE',
        description: 'Definir stack mínima, contratos e mitigações em docs/security/threat-model.md.',
        column: 'backlog',
        priority: 'high',
        size: 'm',
        phase: 'architecture',
        reqIds: ['REQ-02'],
        blockedBy: ['TASK-002'],
        reviewState: 'none',
        githubIssue: null,
        worktreeBranch: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

export function kanbanFilePath(rootDir) {
  return path.join(rootDir, '.alicerce', 'kanban.json');
}

export function loadKanban(rootDir) {
  const file = kanbanFilePath(rootDir);
  const existing = readJsonSafe(file, null);
  if (existing && Array.isArray(existing.tasks)) {
    const policies = {
      wipLimits: {
        ...DEFAULT_POLICIES.wipLimits,
        ...(existing.policies?.wipLimits || {}),
      },
      humanReviewSizes: Array.isArray(existing.policies?.humanReviewSizes)
        ? existing.policies.humanReviewSizes
        : [...DEFAULT_POLICIES.humanReviewSizes],
    };
    return {
      ...existing,
      version: 2,
      columns: KANBAN_COLUMNS,
      policies,
      tasks: existing.tasks.map(normalizeTask),
    };
  }
  return getDefaultKanban(path.basename(path.resolve(rootDir)));
}

export function saveKanban(rootDir, kanban) {
  const updated = {
    ...kanban,
    version: 2,
    columns: KANBAN_COLUMNS,
    policies: kanban.policies || structuredClone(DEFAULT_POLICIES),
    tasks: (kanban.tasks || []).map(normalizeTask),
    updatedAt: new Date().toISOString(),
  };
  writeJsonPretty(kanbanFilePath(rootDir), updated);
  return updated;
}

function nextTaskId(tasks) {
  let max = 0;
  for (const t of tasks) {
    const m = /^TASK-(\d+)$/.exec(t.id || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `TASK-${String(max + 1).padStart(3, '0')}`;
}

function parseListField(val) {
  if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
  if (typeof val === 'string' && val.trim()) {
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function checkWipLimit(kanban, targetColumn, excludeTaskId = null) {
  if (targetColumn === 'done') return { allowed: true, count: 0, limit: Infinity };
  const limit = kanban.policies?.wipLimits?.[targetColumn];
  if (!limit || limit <= 0) return { allowed: true, count: 0, limit: Infinity };
  const count = kanban.tasks.filter(
    (t) => t.column === targetColumn && t.id !== excludeTaskId
  ).length;
  return {
    allowed: count < limit,
    count,
    limit,
  };
}

function validateTransition(kanban, task, targetColumn, { force = false } = {}) {
  if (!KANBAN_COLUMNS.includes(targetColumn)) {
    throw new Error(`Coluna inválida "${targetColumn}". Use: ${KANBAN_COLUMNS.join(', ')}`);
  }
  if (force || task.column === targetColumn) return;

  // 1. Hard WIP Limit
  const wip = checkWipLimit(kanban, targetColumn, task.id);
  if (!wip.allowed) {
    throw new Error(
      `WIP limit atingido para "${getColumnLabel(targetColumn)}" (${wip.count}/${wip.limit}). Conclua ou mova itens antes de puxar "${task.id}".`
    );
  }

  // 2. Dependency Gate (blockedBy)
  if (targetColumn === 'in_progress' || targetColumn === 'done') {
    const unresolved = [];
    for (const depId of task.blockedBy || []) {
      const dep = kanban.tasks.find((t) => t.id === depId);
      if (!dep || dep.column !== 'done') {
        unresolved.push(`${depId} (${dep ? dep.column : 'inexistente'})`);
      }
    }
    if (unresolved.length > 0) {
      throw new Error(
        `Tarefa "${task.id}" está bloqueada por: ${unresolved.join(', ')}. Conclua as dependências antes de mover para "${targetColumn}".`
      );
    }
  }

  // 3. Size-based Autonomy Gate
  const reviewSizes = kanban.policies?.humanReviewSizes || DEFAULT_POLICIES.humanReviewSizes;
  if (
    targetColumn === 'done' &&
    reviewSizes.includes(task.size || 's') &&
    task.reviewState !== 'approved'
  ) {
    throw new Error(
      `Autonomy Gate: tarefa "${task.id}" possui tamanho "${String(task.size).toUpperCase()}" e exige revisão humana antes de ir para "done". Mova para "human_review" e aprove com "alicerce kanban approve ${task.id}".`
    );
  }
}

export function addTask(rootDir, payload) {
  const kanban = loadKanban(rootDir);
  const column = KANBAN_COLUMNS.includes(payload.column) ? payload.column : 'backlog';
  const priority = ['high', 'medium', 'low'].includes(payload.priority) ? payload.priority : 'medium';
  const size = TASK_SIZES.includes(String(payload.size || '').toLowerCase())
    ? String(payload.size).toLowerCase()
    : 's';
  const now = new Date().toISOString();

  if (!payload.force) {
    const wip = checkWipLimit(kanban, column);
    if (!wip.allowed) {
      throw new Error(
        `WIP limit atingido para "${getColumnLabel(column)}" (${wip.count}/${wip.limit}).`
      );
    }
  }

  const task = normalizeTask({
    id: nextTaskId(kanban.tasks),
    title: String(payload.title || '').trim(),
    description: String(payload.description || '').trim(),
    column,
    priority,
    size,
    phase: String(payload.phase || 'implement').trim(),
    reqIds: parseListField(payload.reqIds ?? payload.req),
    blockedBy: parseListField(payload.blockedBy),
    reviewState: column === 'human_review' ? 'awaiting_human' : 'none',
    githubIssue: payload.githubIssue ?? null,
    worktreeBranch: payload.worktreeBranch ?? null,
    createdAt: now,
    updatedAt: now,
  });

  if (!task.title) {
    throw new Error('O título da tarefa é obrigatório.');
  }

  kanban.tasks.push(task);
  saveKanban(rootDir, kanban);
  return task;
}

export function moveTask(rootDir, id, targetColumn, options = {}) {
  const kanban = loadKanban(rootDir);
  const task = kanban.tasks.find((t) => t.id === id);
  if (!task) {
    throw new Error(`Tarefa "${id}" não encontrada.`);
  }
  validateTransition(kanban, task, targetColumn, options);
  task.column = targetColumn;
  if (targetColumn === 'human_review' && task.reviewState === 'none') {
    task.reviewState = 'awaiting_human';
  }
  task.updatedAt = new Date().toISOString();
  saveKanban(rootDir, kanban);
  return task;
}

export function approveTask(rootDir, id, { reviewer = 'human', moveToDone = false } = {}) {
  const kanban = loadKanban(rootDir);
  const task = kanban.tasks.find((t) => t.id === id);
  if (!task) {
    throw new Error(`Tarefa "${id}" não encontrada.`);
  }
  task.reviewState = 'approved';
  task.approvedBy = reviewer;
  task.approvedAt = new Date().toISOString();
  if (moveToDone) {
    validateTransition(kanban, task, 'done', { force: false });
    task.column = 'done';
  }
  task.updatedAt = new Date().toISOString();
  saveKanban(rootDir, kanban);
  return task;
}

export function escalateTask(rootDir, id, { reason = '' } = {}) {
  const kanban = loadKanban(rootDir);
  const task = kanban.tasks.find((t) => t.id === id);
  if (!task) {
    throw new Error(`Tarefa "${id}" não encontrada.`);
  }
  validateTransition(kanban, task, 'human_review', { force: true });
  task.column = 'human_review';
  task.reviewState = 'mid_dev_escalated';
  if (reason) {
    task.escalationReason = String(reason).trim();
  }
  task.updatedAt = new Date().toISOString();
  saveKanban(rootDir, kanban);
  return task;
}

export function updateTask(rootDir, id, patch = {}) {
  const kanban = loadKanban(rootDir);
  const task = kanban.tasks.find((t) => t.id === id);
  if (!task) {
    throw new Error(`Tarefa "${id}" não encontrada.`);
  }

  if (patch.size !== undefined && TASK_SIZES.includes(String(patch.size).toLowerCase())) {
    task.size = String(patch.size).toLowerCase();
  }
  if (patch.reviewState !== undefined) {
    task.reviewState = String(patch.reviewState);
  }
  if (patch.blockedBy !== undefined) {
    task.blockedBy = parseListField(patch.blockedBy);
  }
  if (patch.column !== undefined && patch.column !== task.column) {
    validateTransition(kanban, task, patch.column, { force: Boolean(patch.force) });
    task.column = patch.column;
    if (patch.column === 'human_review' && task.reviewState === 'none') {
      task.reviewState = 'awaiting_human';
    }
  }
  if (patch.title !== undefined) task.title = String(patch.title).trim();
  if (patch.description !== undefined) task.description = String(patch.description).trim();
  if (patch.priority !== undefined && ['high', 'medium', 'low'].includes(patch.priority)) {
    task.priority = patch.priority;
  }
  if (patch.phase !== undefined) task.phase = String(patch.phase).trim();
  if (patch.reqIds !== undefined) {
    task.reqIds = parseListField(patch.reqIds);
  }
  if (patch.githubIssue !== undefined) task.githubIssue = patch.githubIssue;
  if (patch.worktreeBranch !== undefined) task.worktreeBranch = patch.worktreeBranch;

  task.updatedAt = new Date().toISOString();
  saveKanban(rootDir, kanban);
  return task;
}

export function deleteTask(rootDir, id) {
  const kanban = loadKanban(rootDir);
  const before = kanban.tasks.length;
  kanban.tasks = kanban.tasks.filter((t) => t.id !== id);
  if (kanban.tasks.length === before) {
    throw new Error(`Tarefa "${id}" não encontrada.`);
  }
  saveKanban(rootDir, kanban);
  return true;
}

export function getKanbanStats(kanban) {
  const byColumn = Object.fromEntries(KANBAN_COLUMNS.map((c) => [c, 0]));
  for (const t of kanban.tasks) {
    if (byColumn[t.column] !== undefined) byColumn[t.column]++;
  }
  const total = kanban.tasks.length;
  const done = byColumn.done || 0;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return {
    total,
    done,
    percent,
    byColumn,
    wipLimits: kanban.policies?.wipLimits || DEFAULT_POLICIES.wipLimits,
    awaitingHumanReview: byColumn.human_review || 0,
  };
}

export function syncKanbanFromGitCommit(
  rootDir,
  { commitMessage = null, commitHash = null } = {}
) {
  let message = commitMessage;
  let hash = commitHash;

  if (!message) {
    const res = runTool('git', ['log', '-1', '--pretty=%h%n%B'], { cwd: rootDir });
    if (res.status !== 0 || !res.stdout.trim()) {
      return { synced: false, reason: 'Nenhum commit Git disponível.', updated: [], skipped: [] };
    }
    const lines = res.stdout.trim().split(/\r?\n/);
    hash = hash || lines[0]?.trim() || null;
    message = lines.slice(1).join('\n').trim();
  }

  const taskMatches = [...String(message).matchAll(/\b(TASK-\d+)\b/gi)].map((m) =>
    m[1].toUpperCase()
  );
  const reqMatches = [...String(message).matchAll(/\b(REQ-[A-Z0-9-]+)\b/gi)].map((m) =>
    m[1].toUpperCase()
  );

  if (taskMatches.length === 0 && reqMatches.length === 0) {
    return {
      synced: true,
      hash,
      matchedTasks: 0,
      updated: [],
      skipped: [],
      reason: 'Nenhuma referência TASK-xxx ou REQ-xx encontrada no commit.',
    };
  }

  const kanban = loadKanban(rootDir);
  const matched = kanban.tasks.filter(
    (t) =>
      taskMatches.includes(String(t.id).toUpperCase()) ||
      (t.reqIds || []).some((r) => reqMatches.includes(String(r).toUpperCase()))
  );

  const isClosing = /\b(?:closes?|fixes?|resolves?|done|conclui)\b/i.test(message);
  const isDelivery = /^(?:feat|fix|refactor)\b/i.test(message.trim()) || isClosing;
  const reviewSizes = kanban.policies?.humanReviewSizes || DEFAULT_POLICIES.humanReviewSizes;

  const updated = [];
  const skipped = [];

  for (const t of matched) {
    if (t.column === 'done') continue;

    let targetColumn = t.column;
    if (isClosing) {
      targetColumn =
        reviewSizes.includes(t.size || 's') && t.reviewState !== 'approved'
          ? 'human_review'
          : 'done';
    } else if (isDelivery) {
      targetColumn =
        reviewSizes.includes(t.size || 's') && t.reviewState !== 'approved'
          ? 'human_review'
          : 'verify';
    } else if (t.column === 'backlog' || t.column === 'spec') {
      targetColumn = 'in_progress';
    }

    if (targetColumn === t.column) continue;

    try {
      const moved = moveTask(rootDir, t.id, targetColumn);
      updated.push({
        taskId: moved.id,
        from: t.column,
        to: moved.column,
        hash,
      });
    } catch (err) {
      skipped.push({
        taskId: t.id,
        targetColumn,
        reason: err.message,
      });
    }
  }

  return {
    synced: true,
    hash,
    matchedTasks: matched.length,
    updated,
    skipped,
  };
}

