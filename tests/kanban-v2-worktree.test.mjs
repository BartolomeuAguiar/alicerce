import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { planGithubSync } from '../core/github-sync.mjs';
import {
  addTask,
  approveTask,
  escalateTask,
  loadKanban,
  moveTask,
  saveKanban,
  getDefaultKanban,
  syncKanbanFromGitCommit,
} from '../core/kanban.mjs';
import { runTool } from '../core/runner.mjs';
import { initScaffold } from '../core/scaffold.mjs';
import { finishWorktree, listWorktrees, startWorktree } from '../core/worktree.mjs';

const tempDirs = [];

function makeTempDir(prefix = 'alicerce-kb2-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Kanban v2 Guardrails, Worktrees & GitHub Sync Plan', () => {
  it('impõe Hard WIP Limit, bloqueio blockedBy e Autonomy Gate por tamanho (M/L/XL)', () => {
    const dir = makeTempDir();
    saveKanban(dir, { ...getDefaultKanban('demo'), tasks: [] });

    const t1 = addTask(dir, { title: 'Card 1', size: 'xs' });
    const t2 = addTask(dir, { title: 'Card 2', size: 's' });
    const t3 = addTask(dir, { title: 'Card 3', size: 's' });
    const t4 = addTask(dir, { title: 'Card 4 (WIP overflow)', size: 's' });

    moveTask(dir, t1.id, 'in_progress');
    moveTask(dir, t2.id, 'in_progress');
    moveTask(dir, t3.id, 'in_progress');
    assert.throws(() => moveTask(dir, t4.id, 'in_progress'), /WIP limit atingido/);

    // Tamanho XS vai direto para done sem human_review
    moveTask(dir, t1.id, 'done');

    // Dependência blockedBy
    const depBlocker = addTask(dir, { title: 'Base obrigatória', size: 's' });
    const dependent = addTask(dir, {
      title: 'Depende da base',
      size: 'm',
      blockedBy: [depBlocker.id],
    });
    assert.throws(() => moveTask(dir, dependent.id, 'in_progress'), /bloqueada por/);

    // Conclui bloqueador e move dependente tamanho M
    moveTask(dir, depBlocker.id, 'done');
    moveTask(dir, dependent.id, 'in_progress');
    assert.throws(() => moveTask(dir, dependent.id, 'done'), /Autonomy Gate/);

    // Escalation e aprovação humana liberam done
    const escalated = escalateTask(dir, dependent.id, { reason: 'Validar contrato' });
    assert.equal(escalated.column, 'human_review');
    assert.equal(escalated.reviewState, 'mid_dev_escalated');

    const doneTask = approveTask(dir, dependent.id, { reviewer: 'lead', moveToDone: true });
    assert.equal(doneTask.column, 'done');
    assert.equal(doneTask.reviewState, 'approved');
  });

  it('planeja sincronização GitHub Issues offline sem chamar rede', () => {
    const dir = makeTempDir();
    saveKanban(dir, { ...getDefaultKanban('demo'), tasks: [] });
    const t1 = addTask(dir, { title: 'Criar login', size: 'm', priority: 'high' });
    const t2 = addTask(dir, { title: 'Já vinculada', size: 's', githubIssue: 42 });

    const remote = [
      { number: 42, title: `[${t2.id}] Já vinculada`, body: '', state: 'OPEN', labels: [] },
      { number: 77, title: 'Issue aberta no GitHub', body: '', state: 'OPEN', labels: [{ name: 'stage:spec' }] },
    ];

    const plan = planGithubSync(dir, remote, { direction: 'both' });
    assert.equal(plan.toCreate.length, 1);
    assert.equal(plan.toCreate[0].taskId, t1.id);
    assert.equal(plan.toUpdate.length, 1);
    assert.equal(plan.toUpdate[0].issueNumber, 42);
    assert.equal(plan.toImport.length, 1);
    assert.equal(plan.toImport[0].issueNumber, 77);
  });

  it('cria, lista, valida e remove Git worktree isolado para tarefa', () => {
    const repoDir = makeTempDir('alicerce-wt-repo-');
    const wtRoot = makeTempDir('alicerce-wt-pool-');

    runTool('git', ['init', '-b', 'main'], { cwd: repoDir });
    runTool('git', ['config', 'user.email', 'test@example.com'], { cwd: repoDir });
    runTool('git', ['config', 'user.name', 'Test User'], { cwd: repoDir });

    fs.writeFileSync(
      path.join(repoDir, 'package.json'),
      JSON.stringify({ name: 'wt-app', engines: { node: '>=22.0.0' }, scripts: { test: 'node -e "process.exit(0)"' } })
    );
    initScaffold(repoDir, { installHooks: false });
    runTool('git', ['add', '.'], { cwd: repoDir });
    const commitRes = runTool('git', ['commit', '-m', 'chore: init'], { cwd: repoDir });
    assert.equal(commitRes.status, 0, commitRes.stderr);

    const started = startWorktree(repoDir, 'TASK-001', { worktreesRoot: wtRoot });
    assert.equal(started.created, true);
    assert.equal(started.branch, 'task/task-001');
    assert.ok(fs.existsSync(started.path));

    const wts = listWorktrees(repoDir);
    assert.ok(wts.some((w) => w.branch === 'task/task-001'));

    const finished = finishWorktree(repoDir, 'TASK-001', { remove: true });
    assert.equal(finished.gateStatus, 'pass');
    assert.equal(finished.removed, true);
  });

  it('atualiza o Kanban automaticamente a partir de mensagens de commit Git respeitando Autonomy Gate', () => {
    const dir = makeTempDir('alicerce-kb-git-');
    initScaffold(dir, { installHooks: false });

    const small = addTask(dir, { title: 'Ajustar botão', size: 's', req: 'REQ-10' });
    const large = addTask(dir, { title: 'Refatorar módulo', size: 'l', req: 'REQ-11' });

    const res1 = syncKanbanFromGitCommit(dir, {
      commitMessage: `feat: implementa ${small.id} e ${large.id}`,
      commitHash: 'abc1234',
    });
    assert.equal(res1.updated.length, 2);

    const kb1 = loadKanban(dir);
    assert.equal(kb1.tasks.find((t) => t.id === small.id).column, 'verify');
    assert.equal(kb1.tasks.find((t) => t.id === large.id).column, 'human_review');

    const res2 = syncKanbanFromGitCommit(dir, {
      commitMessage: 'fix: closes REQ-10',
      commitHash: 'def5678',
    });
    assert.equal(res2.updated.length, 1);
    const kb2 = loadKanban(dir);
    assert.equal(kb2.tasks.find((t) => t.id === small.id).column, 'done');
  });
});
