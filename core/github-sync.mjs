import { addTask, loadKanban, updateTask } from './kanban.mjs';
import { runTool } from './runner.mjs';

const STAGE_LABEL_PREFIX = 'stage:';
const PRIORITY_LABEL_PREFIX = 'priority:';
const SIZE_LABEL_PREFIX = 'size:';

function taskLabels(task) {
  return [
    `${STAGE_LABEL_PREFIX}${task.column}`,
    `${PRIORITY_LABEL_PREFIX}${task.priority || 'medium'}`,
    `${SIZE_LABEL_PREFIX}${task.size || 's'}`,
  ];
}

function extractTaskIdFromIssue(issue) {
  const m = String(issue.title || '').match(/^\[(TASK-\d+)\]/i);
  if (m) return m[1].toUpperCase();
  const bodyMatch = String(issue.body || '').match(/alicerce-task-id:\s*(TASK-\d+)/i);
  return bodyMatch ? bodyMatch[1].toUpperCase() : null;
}

function columnFromLabels(labels = [], issueState = 'OPEN') {
  if (String(issueState).toUpperCase() === 'CLOSED') return 'done';
  for (const l of labels) {
    const name = typeof l === 'string' ? l : l?.name || '';
    if (name.startsWith(STAGE_LABEL_PREFIX)) {
      return name.slice(STAGE_LABEL_PREFIX.length);
    }
  }
  return 'backlog';
}

export function planGithubSync(rootDir, remoteIssues = [], { direction = 'both' } = {}) {
  const kanban = loadKanban(rootDir);
  const byIssueNum = new Map(remoteIssues.map((iss) => [iss.number, iss]));
  const byTaskId = new Map();

  for (const iss of remoteIssues) {
    const tid = extractTaskIdFromIssue(iss);
    if (tid) byTaskId.set(tid, iss);
  }

  const toCreate = [];
  const toUpdate = [];
  const toImport = [];

  if (direction === 'push' || direction === 'both') {
    for (const task of kanban.tasks) {
      const linked = (task.githubIssue && byIssueNum.get(task.githubIssue)) || byTaskId.get(task.id);
      const desiredLabels = taskLabels(task);
      const desiredState = task.column === 'done' ? 'CLOSED' : 'OPEN';

      if (!linked) {
        toCreate.push({
          taskId: task.id,
          title: `[${task.id}] ${task.title}`,
          body: `${task.description || ''}\n\n<!-- alicerce-task-id: ${task.id} -->`.trim(),
          labels: desiredLabels,
          desiredState,
        });
      } else {
        const currentLabels = (linked.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
        const missingLabels = desiredLabels.filter((l) => !currentLabels.includes(l));
        const staleStageLabels = currentLabels.filter(
          (l) =>
            (l.startsWith(STAGE_LABEL_PREFIX) ||
              l.startsWith(PRIORITY_LABEL_PREFIX) ||
              l.startsWith(SIZE_LABEL_PREFIX)) &&
            !desiredLabels.includes(l)
        );
        const stateChanged = String(linked.state || 'OPEN').toUpperCase() !== desiredState;

        if (missingLabels.length > 0 || staleStageLabels.length > 0 || stateChanged) {
          toUpdate.push({
            taskId: task.id,
            issueNumber: linked.number,
            addLabels: missingLabels,
            removeLabels: staleStageLabels,
            desiredState: stateChanged ? desiredState : null,
          });
        }
      }
    }
  }

  if (direction === 'pull' || direction === 'both') {
    const knownIssueNums = new Set(kanban.tasks.map((t) => t.githubIssue).filter(Boolean));
    const knownTaskIds = new Set(kanban.tasks.map((t) => t.id));

    for (const iss of remoteIssues) {
      const tid = extractTaskIdFromIssue(iss);
      if (knownIssueNums.has(iss.number) || (tid && knownTaskIds.has(tid))) continue;
      if (String(iss.state).toUpperCase() === 'CLOSED') continue;
      toImport.push({
        issueNumber: iss.number,
        title: iss.title,
        column: columnFromLabels(iss.labels, iss.state),
      });
    }
  }

  return {
    direction,
    toCreate,
    toUpdate,
    toImport,
  };
}

function ensureLabels(rootDir, labels) {
  for (const label of labels) {
    const color = label.startsWith('stage:')
      ? '1d4ed8'
      : label.startsWith('priority:')
        ? 'd97706'
        : '6b7280';
    runTool('gh', ['label', 'create', label, '--color', color, '--force'], {
      cwd: rootDir,
      timeoutMs: 15000,
    });
  }
}

export function syncKanbanWithGithub(rootDir, { dryRun = false, direction = 'both' } = {}) {
  const repoProbe = runTool('gh', ['repo', 'view', '--json', 'nameWithOwner'], {
    cwd: rootDir,
    timeoutMs: 15000,
  });
  if (repoProbe.notFound) {
    throw new Error('CLI "gh" não está instalada no ambiente.');
  }
  if (repoProbe.status !== 0) {
    throw new Error(
      `Repositório GitHub não encontrado ou gh sem autenticação: ${(repoProbe.stderr || repoProbe.stdout).trim()}`
    );
  }

  const repoInfo = JSON.parse(repoProbe.stdout);
  const listRes = runTool(
    'gh',
    ['issue', 'list', '--state', 'all', '--limit', '100', '--json', 'number,title,body,state,labels'],
    { cwd: rootDir, timeoutMs: 20000 }
  );
  if (listRes.status !== 0) {
    throw new Error(`Falha ao listar issues no GitHub: ${(listRes.stderr || listRes.stdout).trim()}`);
  }

  const remoteIssues = JSON.parse(listRes.stdout || '[]');
  const plan = planGithubSync(rootDir, remoteIssues, { direction });

  if (dryRun) {
    return {
      dryRun: true,
      repo: repoInfo.nameWithOwner,
      ...plan,
    };
  }

  const allLabels = new Set();
  for (const item of plan.toCreate) item.labels.forEach((l) => allLabels.add(l));
  for (const item of plan.toUpdate) item.addLabels.forEach((l) => allLabels.add(l));
  if (allLabels.size > 0) ensureLabels(rootDir, [...allLabels]);

  const createdIssues = [];
  for (const item of plan.toCreate) {
    const res = runTool(
      'gh',
      ['issue', 'create', '--title', item.title, '--body', item.body, '--label', item.labels.join(',')],
      { cwd: rootDir, timeoutMs: 20000 }
    );
    if (res.status === 0) {
      const m = res.stdout.trim().match(/\/issues\/(\d+)$/);
      const num = m ? Number(m[1]) : null;
      if (num) {
        updateTask(rootDir, item.taskId, { githubIssue: num });
        if (item.desiredState === 'CLOSED') {
          runTool('gh', ['issue', 'close', String(num)], { cwd: rootDir, timeoutMs: 15000 });
        }
      }
      createdIssues.push({ taskId: item.taskId, issueNumber: num });
    }
  }

  for (const item of plan.toUpdate) {
    const args = ['issue', 'edit', String(item.issueNumber)];
    if (item.addLabels.length > 0) args.push('--add-label', item.addLabels.join(','));
    if (item.removeLabels.length > 0) args.push('--remove-label', item.removeLabels.join(','));
    if (item.addLabels.length > 0 || item.removeLabels.length > 0) {
      runTool('gh', args, { cwd: rootDir, timeoutMs: 15000 });
    }
    if (item.desiredState === 'CLOSED') {
      runTool('gh', ['issue', 'close', String(item.issueNumber)], { cwd: rootDir, timeoutMs: 15000 });
    } else if (item.desiredState === 'OPEN') {
      runTool('gh', ['issue', 'reopen', String(item.issueNumber)], { cwd: rootDir, timeoutMs: 15000 });
    }
  }

  const importedTasks = [];
  for (const imp of plan.toImport) {
    const task = addTask(rootDir, {
      title: imp.title,
      column: imp.column,
      githubIssue: imp.issueNumber,
      force: true,
    });
    importedTasks.push(task.id);
  }

  return {
    dryRun: false,
    repo: repoInfo.nameWithOwner,
    createdIssues,
    updatedIssues: plan.toUpdate.map((u) => u.issueNumber),
    importedTasks,
  };
}
