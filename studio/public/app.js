const COLUMNS = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'spec', label: 'Spec / Design' },
  { id: 'in_progress', label: 'Em Progresso' },
  { id: 'verify', label: 'Verificação' },
  { id: 'human_review', label: 'Revisão Humana' },
  { id: 'done', label: 'Concluído' },
];

const state = {
  overview: null,
  spec: null,
  features: [],
  kanban: null,
  report: null,
  ledger: null,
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

function setupTheme() {
  document.getElementById('theme-toggle').addEventListener('click', () => {
    document.body.classList.toggle('theme-light');
  });
}

function updatePromptPreview() {
  const harness = document.getElementById('harness-select').value;
  const phase = document.getElementById('phase-select').value;
  const project = document.getElementById('spec-project-name').value || 'projeto-sdd';
  const pain = document.getElementById('block-pain').value.trim();
  const rules = document.getElementById('block-rules').value.trim();

  const phaseInstructions = {
    clarify:
      'Use a skill sdd-clarify: execute "alicerce spec analyze", resolva ambiguidades [NEEDS CLARIFICATION] e refine critérios em sintaxe EARS.',
    architecture:
      'Use a skill sdd-architecture: leia docs/constitution.md e docs/specs/, defina arquitetura KISS, ADR, Threat Model e popule .alicerce/kanban.json.',
    design:
      'Use a skill sdd-design-handoff: crie docs/design/design-brief.md com tokens WCAG AA, breakpoints e prompts visuais.',
    implement:
      'Use a skill sdd-implement: execute "alicerce context <alvo> --budget 4000", implemente APENAS 1 tarefa do Kanban e valide com "alicerce gate pre-push".',
    review:
      'Use a skill code-review-simplify: valide o diff contra docs/constitution.md, OWASP e EARS; escale tarefas M/L/XL para human_review.',
    audit:
      'Execute "alicerce gate all" e "alicerce ledger verify" aplicando sec-owasp-audit, compat-matrix-check e test-guided-qa.',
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
    '- Respeite docs/constitution.md, WIP limits e Autonomy Gates por tamanho.',
    '- Use "alicerce compact -- <cmd>" para economizar tokens e valide com "alicerce gate all".',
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
  const saved = ov.ledgerSummary?.tokensSavedTotal || 0;
  document.getElementById('tokens-badge').textContent = `Tokens economizados: ${saved}`;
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

function renderFeatures() {
  const listEl = document.getElementById('features-list');
  clearNode(listEl);
  if (!state.features || state.features.length === 0) {
    listEl.appendChild(
      el('p', {
        className: 'subtitle',
        textContent: 'Nenhuma feature por pasta criada ainda. Use o formulário acima para criar a primeira.',
      })
    );
    return;
  }

  for (const feat of state.features) {
    listEl.appendChild(
      el('article', { className: 'skill-card' }, [
        el('div', {}, [
          el('h4', { textContent: feat.slug }),
          el('p', {
            textContent: `EARS: ${feat.earsCount} | Tarefas: ${feat.tasks.completed}/${feat.tasks.total} (${feat.percent}%) | Clarificações: ${feat.clarifications}`,
          }),
        ]),
        el('div', { className: 'actions-row' }, [
          el('span', { className: 'badge', textContent: feat.status.toUpperCase() }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-small',
            textContent: 'Verificar EARS',
            onClick: async () => {
              const res = await api(`/api/features/${encodeURIComponent(feat.slug)}/verify`);
              const v = res.verification;
              document.getElementById('spec-status').textContent =
                `Feature ${v.slug}: ${v.status.toUpperCase()} (EARS=${v.earsCount}, Clarificações=${v.clarifications})`;
            },
          }),
        ]),
      ])
    );
  }
}

function showKanbanError(message) {
  const elErr = document.getElementById('kanban-error');
  if (!message) {
    elErr.hidden = true;
    elErr.textContent = '';
    return;
  }
  elErr.textContent = message;
  elErr.hidden = false;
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

  const wipLimits = kb.policies?.wipLimits || {};

  for (let colIdx = 0; colIdx < COLUMNS.length; colIdx++) {
    const col = COLUMNS[colIdx];
    const tasks = kb.tasks.filter((t) => t.column === col.id);
    const limit = wipLimits[col.id];
    const wipLabel = limit && col.id !== 'done' ? `${tasks.length}/${limit}` : String(tasks.length);

    const colNode = el('section', { className: 'kanban-col' }, [
      el('div', { className: 'kanban-col-header' }, [
        el('span', { textContent: col.label }),
        el('span', { className: 'badge', textContent: wipLabel }),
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
      if (task.column === 'human_review' && task.reviewState !== 'approved') {
        actions.push(
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-small',
            textContent: 'Aprovar',
            onClick: () => approveCard(task.id),
          })
        );
      }
      if (task.column === 'in_progress' || task.column === 'verify') {
        actions.push(
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-small',
            textContent: 'Escalar',
            onClick: () => escalateCard(task.id),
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

      const sizeBadge = String(task.size || 's').toUpperCase();
      const reviewTag = task.reviewState === 'approved' ? ' · APROVADO' : '';
      const card = el('article', { className: 'kanban-card' }, [
        el('div', { className: 'kanban-card-meta' }, [
          el('span', { textContent: `${task.id} · ${task.priority.toUpperCase()} · ${sizeBadge}${reviewTag}` }),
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
  showKanbanError('');
  try {
    const data = await api(`/api/kanban/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ column: targetColumn }),
    });
    state.kanban = data.kanban;
    renderKanban();
  } catch (err) {
    showKanbanError(err.message);
  }
}

async function approveCard(id) {
  showKanbanError('');
  try {
    const data = await api(`/api/kanban/tasks/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ reviewer: 'studio-user', moveToDone: true }),
    });
    state.kanban = data.kanban;
    renderKanban();
  } catch (err) {
    showKanbanError(err.message);
  }
}

async function escalateCard(id) {
  showKanbanError('');
  try {
    const data = await api(`/api/kanban/tasks/${encodeURIComponent(id)}/escalate`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Escalado manualmente via Alicerce Studio.' }),
    });
    state.kanban = data.kanban;
    renderKanban();
  } catch (err) {
    showKanbanError(err.message);
  }
}

async function removeCard(id) {
  showKanbanError('');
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
  } else {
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
    } else {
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
  }

  renderLedger();
}

function renderLedger() {
  const statusEl = document.getElementById('ledger-status');
  const entriesEl = document.getElementById('ledger-entries');
  clearNode(entriesEl);
  if (!state.ledger) return;

  const v = state.ledger.verification;
  statusEl.textContent = `Cadeia SHA-256: ${v.valid ? 'ÍNTEGRA' : 'CORROMPIDA'} | Registros: ${v.totalEntries} | Tokens economizados: ${v.tokensSavedTotal}`;

  const recent = [...(state.ledger.entries || [])].reverse().slice(0, 6);
  if (recent.length === 0) {
    entriesEl.appendChild(el('li', { textContent: 'Nenhum registro no ledger ainda.' }));
    return;
  }
  for (const e of recent) {
    entriesEl.appendChild(
      el('li', {
        textContent: `${e.id} [${e.type}:${e.status}] ${e.summary} (${String(e.entryHash || '').slice(0, 10)})`,
      })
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

  document.getElementById('analyze-spec-btn').addEventListener('click', async () => {
    const res = await api('/api/spec/analyze');
    const box = document.getElementById('analyze-result');
    box.hidden = false;
    document.getElementById('analyze-summary').textContent =
      `Status: ${res.status.toUpperCase()} | Requisitos: ${res.requirementsCount} | Cobertura MUST: ${res.coveragePercent}% | Ambiguidades: ${res.ambiguitiesCount}`;
    const list = document.getElementById('analyze-findings');
    clearNode(list);
    if (res.findings.length === 0) {
      list.appendChild(el('li', { textContent: 'Consistência aprovada sem lacunas.' }));
    } else {
      for (const f of res.findings) {
        list.appendChild(el('li', { textContent: `[${f.severity}] ${f.file}: ${f.message}` }));
      }
    }
  });

  document.getElementById('ctx-build-btn').addEventListener('click', async () => {
    const target = document.getElementById('ctx-target').value || '.';
    const budget = document.getElementById('ctx-budget').value || '4000';
    const list = document.getElementById('ctx-sources');
    clearNode(list);
    try {
      const { pack } = await api(
        `/api/context?target=${encodeURIComponent(target)}&budget=${encodeURIComponent(budget)}`
      );
      document.getElementById('ctx-summary').textContent =
        `Estimativa: ${pack.totalTokensEst} / ${pack.budget} tokens (${pack.withinBudget ? 'DENTRO DO BUDGET' : `EXCEDE em ${pack.overflowTokens}`})`;
      for (const s of pack.sources) {
        list.appendChild(el('li', { textContent: `[${s.kind}] ${s.path} (~${s.tokensEst} tokens)` }));
      }
    } catch (err) {
      document.getElementById('ctx-summary').textContent = `Erro: ${err.message}`;
    }
  });

  document.getElementById('feature-create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const slug = document.getElementById('feature-slug').value.trim();
    const title = document.getElementById('feature-title').value.trim();
    try {
      const data = await api('/api/features', {
        method: 'POST',
        body: JSON.stringify({ slug, title }),
      });
      state.features = data.features || [];
      document.getElementById('feature-slug').value = '';
      document.getElementById('feature-title').value = '';
      renderFeatures();
    } catch (err) {
      document.getElementById('spec-status').textContent = `Erro: ${err.message}`;
    }
  });

  document.getElementById('copy-prompt-btn').addEventListener('click', async () => {
    const text = document.getElementById('generated-prompt').value;
    await navigator.clipboard?.writeText(text).catch(() => {});
    document.getElementById('copy-status').textContent = 'Prompt copiado!';
  });

  document.getElementById('kanban-add-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showKanbanError('');
    try {
      const data = await api('/api/kanban/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('task-title').value,
          req: document.getElementById('task-req').value,
          size: document.getElementById('task-size').value,
          priority: document.getElementById('task-priority').value,
        }),
      });
      state.kanban = data.kanban;
      document.getElementById('task-title').value = '';
      document.getElementById('task-req').value = '';
      renderKanban();
    } catch (err) {
      showKanbanError(err.message);
    }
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
      state.ledger = await api('/api/ledger');
      renderAudit();
      statusEl.textContent = `Concluído: ${data.report.status.toUpperCase()} (${data.report.durationMs}ms)`;
    } catch (err) {
      statusEl.textContent = `Erro: ${err.message}`;
    }
  });

  document.getElementById('guard-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const command = document.getElementById('guard-cmd').value;
    const { result } = await api('/api/guard/check', {
      method: 'POST',
      body: JSON.stringify({ command }),
    });
    document.getElementById('guard-result').textContent =
      `[${result.decision}] (${result.rule}) ${result.reason}`;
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

  const [overview, specRes, featRes, kanbanRes, reportRes, ledgerRes, skillsRes] = await Promise.all([
    api('/api/overview'),
    api('/api/spec'),
    api('/api/features'),
    api('/api/kanban'),
    api('/api/reports/latest'),
    api('/api/ledger'),
    api('/api/skills'),
  ]);

  state.overview = overview;
  state.spec = specRes.spec;
  state.features = featRes.features || [];
  state.kanban = kanbanRes.kanban;
  state.report = reportRes.report;
  state.ledger = ledgerRes;
  state.skills = skillsRes.skills || [];

  renderOverview();
  renderSpecForm();
  renderFeatures();
  renderKanban();
  renderAudit();
  renderSkills();
}

init().catch((err) => {
  document.getElementById('project-meta').textContent = `Falha ao carregar: ${err.message}`;
});
