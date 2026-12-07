const COLUMNS = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'spec', label: 'Spec / Design' },
  { id: 'in_progress', label: 'Em Progresso' },
  { id: 'verify', label: 'Verificação' },
  { id: 'done', label: 'Concluído' },
];

const state = {
  overview: null,
  spec: null,
  kanban: null,
  report: null,
  skills: [],
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== undefined && v !== null) {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (typeof child === 'string') node.appendChild(document.createTextNode(child));
    else if (child) node.appendChild(child);
  }
  return node;
}

function clearNode(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

// Tabs
function setupTabs() {
  const tabs = document.querySelectorAll('.tab');
  const panels = document.querySelectorAll('.tab-panel');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      panels.forEach((p) => {
        const active = p.id === `tab-${target}`;
        p.classList.toggle('active', active);
        p.hidden = !active;
      });
    });
  });
}

// Theme toggle
function setupTheme() {
  const btn = document.getElementById('theme-toggle');
  btn.addEventListener('click', () => {
    document.body.classList.toggle('theme-light');
  });
}

// Prompt generator
function updatePromptPreview() {
  const harness = document.getElementById('harness-select').value;
  const phase = document.getElementById('phase-select').value;
  const project = document.getElementById('spec-project-name').value || 'projeto-sdd';
  const pain = document.getElementById('block-pain').value.trim();
  const rules = document.getElementById('block-rules').value.trim();

  const phaseInstructions = {
    architecture:
      'Use a skill sdd-architecture: leia docs/specs/00-spec.md, defina arquitetura KISS, crie ADR em docs/adr/, Threat Model em docs/security/threat-model.md e popule .alicerce/kanban.json.',
    design:
      'Use a skill sdd-design-handoff: crie docs/design/design-brief.md com tokens de cor WCAG AA, breakpoints e prompts para Google Stitch / geração de logo.',
    implement:
      'Use a skill sdd-implement: selecione APENAS 1 tarefa prioritária do Kanban (.alicerce/kanban.json), escreva código + testes e valide com "alicerce gate pre-push" antes de concluir.',
    audit:
      'Execute "alicerce gate all" e aplique as skills sec-owasp-audit, compat-matrix-check e test-guided-qa para validar segurança, compatibilidade e testes.',
  };

  const harnessHint = {
    antigravity: 'Siga AGENTS.md e as skills em .agents/skills/.',
    'claude-code': 'Siga CLAUDE.md (@AGENTS.md) e as skills em .claude/skills/.',
    cursor: 'Siga AGENTS.md, .cursor/rules/*.mdc e as skills em .agents/skills/.',
    codex: 'Siga AGENTS.md e as skills em .agents/skills/.',
    copilot: 'Siga AGENTS.md e as skills em .agents/skills/.',
  };

  const lines = [
    `Projeto: ${project}`,
    `Harness: ${harness} (${harnessHint[harness]})`,
    '',
    `Objetivo: ${phaseInstructions[phase]}`,
    '',
    pain ? `Resumo do Problema: ${pain}` : 'Spec completa em: docs/specs/00-spec.md',
    rules ? `Restrições & Escopo Negativo: ${rules}` : '',
    '',
    'Regras inegociáveis:',
    '- Não implemente itens fora do escopo negativo.',
    '- Nunca exponha .env ou segredos e valide com "alicerce gate all".',
  ].filter((x, idx, arr) => !(x === '' && arr[idx - 1] === ''));

  document.getElementById('generated-prompt').value = lines.join('\n');
}

function renderOverview() {
  const ov = state.overview;
  if (!ov) return;
  document.getElementById('project-meta').textContent = `${ov.projectName} — ${ov.rootDir}`;
  document.getElementById('stacks-badge').textContent = `Stacks: ${
    ov.stacks.length ? ov.stacks.join(', ') : 'genérico'
  }`;
  document.getElementById('harness-badge').textContent = `Skills: ${ov.harnesses.validSkills}/${ov.harnesses.skillsCount} (${ov.harnesses.claudeSync.mode})`;
}

function renderSpecForm() {
  const spec = state.spec;
  if (!spec) return;
  const b = spec.blocks || {};
  document.getElementById('spec-project-name').value = spec.projectName || '';
  document.getElementById('block-pain').value = b.purposeAndPain || '';
  document.getElementById('block-audience').value = b.audienceAndSuccess || '';
  document.getElementById('block-rules').value = b.rulesAndNegativeScope || '';
  document.getElementById('block-priorities').value = b.prioritiesAndRequirements || '';
  document.getElementById('block-nfrs').value = b.designAndNfrs || '';
  updatePromptPreview();
}

function renderKanban() {
  const kb = state.kanban;
  const board = document.getElementById('kanban-board');
  clearNode(board);
  if (!kb) return;

  const total = kb.tasks.length;
  const doneCount = kb.tasks.filter((t) => t.column === 'done').length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  document.getElementById('kanban-progress-label').textContent = `${pct}% concluído (${doneCount}/${total})`;
  document.getElementById('kanban-progress-fill').style.width = `${pct}%`;

  for (let colIdx = 0; colIdx < COLUMNS.length; colIdx++) {
    const col = COLUMNS[colIdx];
    const tasks = kb.tasks.filter((t) => t.column === col.id);

    const colNode = el('section', { className: 'kanban-col' }, [
      el('div', { className: 'kanban-col-header' }, [
        el('span', { textContent: col.label }),
        el('span', { className: 'badge', textContent: String(tasks.length) }),
      ]),
    ]);

    for (const task of tasks) {
      const actions = [];
      if (colIdx > 0) {
        actions.push(
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-small',
            textContent: '←',
            title: `Mover para ${COLUMNS[colIdx - 1].label}`,
            onClick: () => moveCard(task.id, COLUMNS[colIdx - 1].id),
          })
        );
      }
      if (colIdx < COLUMNS.length - 1) {
        actions.push(
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-small',
            textContent: '→',
            title: `Mover para ${COLUMNS[colIdx + 1].label}`,
            onClick: () => moveCard(task.id, COLUMNS[colIdx + 1].id),
          })
        );
      }
      actions.push(
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-small',
          textContent: 'Remover',
          onClick: () => removeCard(task.id),
        })
      );

      const card = el('article', { className: 'kanban-card' }, [
        el('div', { className: 'kanban-card-meta' }, [
          el('span', { textContent: `${task.id} · ${task.priority.toUpperCase()}` }),
          el('span', { textContent: (task.reqIds || []).join(', ') }),
        ]),
        el('div', { className: 'kanban-card-title', textContent: task.title }),
        el('div', { className: 'kanban-card-actions' }, actions),
      ]);

      colNode.appendChild(card);
    }

    board.appendChild(colNode);
  }
}

async function moveCard(id, targetColumn) {
  const data = await api(`/api/kanban/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ column: targetColumn }),
  });
  state.kanban = data.kanban;
  renderKanban();
}

async function removeCard(id) {
  const data = await api(`/api/kanban/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  state.kanban = data.kanban;
  renderKanban();
}

function renderAudit() {
  const pillarsEl = document.getElementById('audit-pillars');
  const tbody = document.getElementById('findings-tbody');
  clearNode(pillarsEl);
  clearNode(tbody);

  const report = state.report;
  if (!report) {
    pillarsEl.appendChild(
      el('div', {
        className: 'pillar-card',
        textContent: 'Nenhuma auditoria executada ainda. Clique em "Executar Auditoria Agora".',
      })
    );
    return;
  }

  for (const c of report.checks || []) {
    const statusClass = c.status === 'pass' ? 'pillar-status-pass' : 'pillar-status-fail';
    pillarsEl.appendChild(
      el('div', { className: `pillar-card ${statusClass}` }, [
        el('strong', { textContent: c.name.toUpperCase() }),
        el('div', {
          textContent: `Status: ${c.status.toUpperCase()} (${(c.findings || []).length} achado(s) · ${c.durationMs}ms)`,
        }),
      ])
    );
  }

  const filter = document.getElementById('severity-filter').value;
  const rows = [];
  for (const c of report.checks || []) {
    for (const f of c.findings || []) {
      if (filter !== 'ALL' && f.severity !== filter) continue;
      rows.push({ pillar: c.name, ...f });
    }
  }

  if (rows.length === 0) {
    tbody.appendChild(
      el('tr', {}, [
        el('td', { colspan: '4', textContent: 'Nenhum achado para o filtro selecionado.' }),
      ])
    );
    return;
  }

  for (const r of rows) {
    const loc = r.line ? `${r.file}:${r.line}` : r.file;
    tbody.appendChild(
      el('tr', {}, [
        el('td', {}, [el('span', { className: `sev-badge sev-${r.severity}`, textContent: r.severity })]),
        el('td', { textContent: r.pillar }),
        el('td', { textContent: loc }),
        el('td', {}, [
          el('div', { textContent: r.message }),
          r.remediation ? el('small', { className: 'subtitle', textContent: `Ação: ${r.remediation}` }) : null,
        ]),
      ])
    );
  }
}

function renderSkills(filterText = '') {
  const grid = document.getElementById('skills-grid');
  clearNode(grid);
  const query = filterText.trim().toLowerCase();

  const filtered = state.skills.filter((s) => {
    if (!query) return true;
    return (
      (s.folder || '').toLowerCase().includes(query) ||
      (s.description || '').toLowerCase().includes(query)
    );
  });

  for (const skill of filtered) {
    grid.appendChild(
      el('article', { className: 'skill-card' }, [
        el('div', {}, [
          el('h4', { textContent: skill.name || skill.folder }),
          el('p', { textContent: skill.description || 'Sem descrição' }),
        ]),
        el('div', { className: 'actions-row' }, [
          el('span', { className: 'badge', textContent: skill.valid ? 'Válida' : 'Inválida' }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-small',
            textContent: 'Usar Skill no Prompt',
            onClick: async () => {
              const snippet = `Ative e siga a skill "${skill.name || skill.folder}" (${skill.path}).`;
              await navigator.clipboard?.writeText(snippet).catch(() => {});
              document.getElementById('helpchat-status').textContent = `Copiado: ${snippet}`;
            },
          }),
        ]),
      ])
    );
  }
}

async function init() {
  setupTabs();
  setupTheme();

  ['harness-select', 'phase-select', 'spec-project-name', 'block-pain', 'block-rules'].forEach(
    (id) => {
      document.getElementById(id).addEventListener('input', updatePromptPreview);
      document.getElementById(id).addEventListener('change', updatePromptPreview);
    }
  );

  document.getElementById('save-spec-btn').addEventListener('click', async () => {
    const statusEl = document.getElementById('spec-status');
    statusEl.textContent = 'Salvando...';
    try {
      const data = await api('/api/spec', {
        method: 'POST',
        body: JSON.stringify({
          projectName: document.getElementById('spec-project-name').value,
          blocks: {
            purposeAndPain: document.getElementById('block-pain').value,
            audienceAndSuccess: document.getElementById('block-audience').value,
            rulesAndNegativeScope: document.getElementById('block-rules').value,
            prioritiesAndRequirements: document.getElementById('block-priorities').value,
            designAndNfrs: document.getElementById('block-nfrs').value,
          },
        }),
      });
      state.spec = data.spec;
      statusEl.textContent = 'Salvo em docs/specs/00-spec.md!';
    } catch (err) {
      statusEl.textContent = `Erro: ${err.message}`;
    }
  });

  document.getElementById('copy-prompt-btn').addEventListener('click', async () => {
    const text = document.getElementById('generated-prompt').value;
    await navigator.clipboard?.writeText(text).catch(() => {});
    document.getElementById('copy-status').textContent = 'Prompt copiado!';
  });

  document.getElementById('kanban-add-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('task-title').value;
    const req = document.getElementById('task-req').value;
    const priority = document.getElementById('task-priority').value;
    const data = await api('/api/kanban/tasks', {
      method: 'POST',
      body: JSON.stringify({ title, req, priority }),
    });
    state.kanban = data.kanban;
    document.getElementById('task-title').value = '';
    document.getElementById('task-req').value = '';
    renderKanban();
  });

  document.getElementById('run-gate-btn').addEventListener('click', async () => {
    const statusEl = document.getElementById('audit-status');
    statusEl.textContent = 'Executando gate completo...';
    try {
      const data = await api('/api/gates/run', {
        method: 'POST',
        body: JSON.stringify({ profile: 'all' }),
      });
      state.report = data.report;
      renderAudit();
      statusEl.textContent = `Concluído: ${data.report.status.toUpperCase()} (${data.report.durationMs}ms)`;
    } catch (err) {
      statusEl.textContent = `Erro: ${err.message}`;
    }
  });

  document.getElementById('severity-filter').addEventListener('change', renderAudit);
  document.getElementById('skills-search').addEventListener('input', (e) => {
    renderSkills(e.target.value);
  });

  document.getElementById('helpchat-copy-btn').addEventListener('click', async () => {
    const q = document.getElementById('helpchat-question').value.trim();
    const prompt = `Ative a skill "teacher-mentor" (/helpchat, SOMENTE LEITURA, não edite arquivos). Explique de forma didática baseada no código e na spec: ${q || 'como a arquitetura deste projeto está organizada.'}`;
    await navigator.clipboard?.writeText(prompt).catch(() => {});
    document.getElementById('helpchat-status').textContent = 'Prompt do Agente Professor copiado!';
  });

  const [overview, specRes, kanbanRes, reportRes, skillsRes] = await Promise.all([
    api('/api/overview'),
    api('/api/spec'),
    api('/api/kanban'),
    api('/api/reports/latest'),
    api('/api/skills'),
  ]);

  state.overview = overview;
  state.spec = specRes.spec;
  state.kanban = kanbanRes.kanban;
  state.report = reportRes.report;
  state.skills = skillsRes.skills || [];

  renderOverview();
  renderSpecForm();
  renderKanban();
  renderAudit();
  renderSkills();
}

init().catch((err) => {
  document.getElementById('project-meta').textContent = `Falha ao carregar: ${err.message}`;
});
