import path from 'node:path';
import { readJsonSafe, writeJsonPretty } from './utils.mjs';

export const KANBAN_COLUMNS = ['backlog', 'spec', 'in_progress', 'verify', 'done'];

const COLUMN_LABELS = {
  backlog: 'Backlog',
  spec: 'Spec / Design',
  in_progress: 'Em Progresso',
  verify: 'Verificação',
  done: 'Concluído',
};

export function getColumnLabel(col) {
  return COLUMN_LABELS[col] || col;
}

export function getDefaultKanban(projectName = 'projeto-sdd') {
  const now = new Date().toISOString();
  return {
    version: 1,
    projectName,
    updatedAt: now,
    columns: KANBAN_COLUMNS,
    tasks: [
      {
        id: 'TASK-001',
        title: 'Bootstrap e auditoria inicial de ambiente (.gitignore e hooks)',
        description: 'Rodar alicerce doctor, conferir .gitignore e sincronizar harnesses.',
        column: 'backlog',
        priority: 'high',
        phase: 'bootstrap',
        reqIds: ['REQ-01'],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'TASK-002',
        title: 'Especificação SDD nos 5 blocos (docs/specs/00-spec.md)',
        description: 'Preencher dor, público, regras + escopo negativo, prioridades MoSCoW e NFRs.',
        column: 'backlog',
        priority: 'high',
        phase: 'spec',
        reqIds: ['REQ-01'],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'TASK-003',
        title: 'Arquitetura KISS, ADR inicial e Threat Model STRIDE',
        description: 'Definir stack mínima, contratos e mitigações em docs/security/threat-model.md.',
        column: 'backlog',
        priority: 'high',
        phase: 'architecture',
        reqIds: ['REQ-02'],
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
    return existing;
  }
  return getDefaultKanban(path.basename(path.resolve(rootDir)));
}

export function saveKanban(rootDir, kanban) {
  const updated = {
    ...kanban,
    version: 1,
    columns: KANBAN_COLUMNS,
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

export function addTask(rootDir, payload) {
  const kanban = loadKanban(rootDir);
  const column = KANBAN_COLUMNS.includes(payload.column) ? payload.column : 'backlog';
  const priority = ['high', 'medium', 'low'].includes(payload.priority) ? payload.priority : 'medium';
  const now = new Date().toISOString();

  const reqIds = Array.isArray(payload.reqIds)
    ? payload.reqIds.filter(Boolean)
    : typeof payload.req === 'string' && payload.req.trim()
      ? payload.req.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  const task = {
    id: nextTaskId(kanban.tasks),
    title: String(payload.title || '').trim(),
    description: String(payload.description || '').trim(),
    column,
    priority,
    phase: String(payload.phase || 'implement').trim(),
    reqIds,
    createdAt: now,
    updatedAt: now,
  };

  if (!task.title) {
    throw new Error('O título da tarefa é obrigatório.');
  }

  kanban.tasks.push(task);
  saveKanban(rootDir, kanban);
  return task;
}

export function moveTask(rootDir, id, targetColumn) {
  if (!KANBAN_COLUMNS.includes(targetColumn)) {
    throw new Error(`Coluna inválida "${targetColumn}". Use: ${KANBAN_COLUMNS.join(', ')}`);
  }
  const kanban = loadKanban(rootDir);
  const task = kanban.tasks.find((t) => t.id === id);
  if (!task) {
    throw new Error(`Tarefa "${id}" não encontrada.`);
  }
  task.column = targetColumn;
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

  if (patch.title !== undefined) task.title = String(patch.title).trim();
  if (patch.description !== undefined) task.description = String(patch.description).trim();
  if (patch.priority !== undefined && ['high', 'medium', 'low'].includes(patch.priority)) {
    task.priority = patch.priority;
  }
  if (patch.phase !== undefined) task.phase = String(patch.phase).trim();
  if (patch.column !== undefined) {
    if (!KANBAN_COLUMNS.includes(patch.column)) {
      throw new Error(`Coluna inválida "${patch.column}".`);
    }
    task.column = patch.column;
  }
  if (Array.isArray(patch.reqIds)) {
    task.reqIds = patch.reqIds.filter(Boolean);
  }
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
  return { total, done, percent, byColumn };
}
