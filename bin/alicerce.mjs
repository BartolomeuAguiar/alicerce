#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCompatibility } from '../core/checks/compatibility.mjs';
import { checkGitignore } from '../core/checks/gitignore.mjs';
import { checkSecrets } from '../core/checks/secrets.mjs';
import { checkSecurity } from '../core/checks/security.mjs';
import { checkTests } from '../core/checks/tests.mjs';
import { runCompacted } from '../core/compactor.mjs';
import { buildContextPack, createMicroSpec } from '../core/context.mjs';
import { detectProject } from '../core/detector.mjs';
import { createFeature, listFeatures, verifyFeature } from '../core/features.mjs';
import { GATE_PROFILES, runGate } from '../core/gates.mjs';
import { syncKanbanWithGithub } from '../core/github-sync.mjs';
import { evaluateCommand } from '../core/guard.mjs';
import { syncHarnesses, validateHarnesses } from '../core/harnesses.mjs';
import {
  addTask,
  approveTask,
  escalateTask,
  getColumnLabel,
  getKanbanStats,
  loadKanban,
  moveTask,
  syncKanbanFromGitCommit,
} from '../core/kanban.mjs';
import { readLedger, verifyLedger } from '../core/ledger.mjs';
import { initScaffold } from '../core/scaffold.mjs';
import { analyzeSpecs, inspectModelsDocument } from '../core/spec-analyzer.mjs';
import { isGitRepo } from '../core/utils.mjs';
import { cleanWorktrees, finishWorktree, listWorktrees, startWorktree } from '../core/worktree.mjs';
import { startStudioServer } from '../studio/server.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_PATH = path.resolve(__dirname, '..', 'package.json');
const VERSION = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8')).version;

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  const passthrough = [];

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--') {
      passthrough.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (token === '-v') {
      flags.version = true;
    } else if (token === '-h') {
      flags.help = true;
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags, passthrough };
}

function printCheckResult(result) {
  const icon = result.status === 'pass' ? 'PASS' : 'FAIL';
  console.log(`\n[${icon}] Check: ${result.name} (${result.durationMs}ms)`);
  if (!result.findings || result.findings.length === 0) {
    console.log('  Nenhum achado.');
    return;
  }
  for (const f of result.findings) {
    const loc = f.line ? `${f.file}:${f.line}` : f.file;
    console.log(`  - [${f.severity}] ${loc} — ${f.message}`);
    if (f.remediation) {
      console.log(`    Ação: ${f.remediation}`);
    }
  }
}

function printHelp() {
  console.log(`Alicerce v${VERSION} — Scaffold Multi-Harness para Vibe Coding Sólido

Uso:
  alicerce <comando> [opções]

Comandos Core & Auditoria:
  init [dir] [--force] [--no-hooks]         Inicializa scaffold SDD v2 no diretório
  doctor [--json]                           Diagnostica ambiente, stacks, harnesses e ledger
  detect [--json]                           Lista stacks detectadas e ferramentas instaladas
  check <secrets|gitignore|security|compat|tests> [--staged] [--deep]
  gate [pre-commit|pre-push|all] [--deep]   Executa portão de qualidade + grava no Ledger
  sync-harnesses [--check] [--json]         Valida e sincroniza .agents/skills e .claude/skills

SDD v2 (Spec Kit + Specly + SpecDD):
  feature <new|list|verify> [slug]          Gerencia pacotes de feature (EARS/design/tasks)
  sdd new <caminho> [--force]               Cria micro-spec .sdd co-localizada ao módulo
  context [caminho] [--feature s] [--budget 4000]  Monta context pack mínimo + tokens
  spec <analyze|summary> [--json]           Analisa consistência REQ-xx, modelos e exibe resumo

Kanban v2, Subagentes & Economia de Tokens:
  kanban <list|stats|add|move|approve|escalate|sync-github>
  worktree <start|list|finish|clean> [ID]   Gerencia Git worktrees isolados por tarefa
  compact [--max-lines 40] -- <cmd> [...]   Executa comando com compactação estilo RTK
  guard "<comando>" [--json]                Avalia risco de comando (ALLOW/WARN/BLOCK)
  ledger [list|verify|stats] [--json]       Audita trilha SHA-256 e economia de tokens
  studio [--port 4173] [--host 127.0.0.1]   Sobe o Alicerce Studio Web local`);
}

async function main() {
  const { positionals, flags, passthrough } = parseArgs(process.argv.slice(2));
  const cmd = positionals[0];
  const rootDir = path.resolve(flags.cwd || process.cwd());
  const asJson = Boolean(flags.json);

  if (flags.version) {
    console.log(VERSION);
    return;
  }

  if (!cmd || cmd === 'help' || flags.help) {
    printHelp();
    return;
  }

  if (cmd === 'init') {
    const targetDir = path.resolve(positionals[1] || rootDir);
    const res = initScaffold(targetDir, {
      force: Boolean(flags.force),
      installHooks: flags['no-hooks'] ? false : true,
    });
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    console.log(`Alicerce v${VERSION} inicializado em: ${res.targetDir}`);
    console.log(`Stacks detectadas: ${res.stacks.length ? res.stacks.join(', ') : 'genérico'}`);
    console.log(`Arquivos criados: ${res.created.length} | Preservados: ${res.skipped.length}`);
    console.log(`Skills sincronizadas: ${res.skillsCount} (${res.harnesses.mode})`);
    console.log(`Git hooks instalados: ${res.hooksInstalled ? 'sim' : 'não (dir sem .git ou --no-hooks)'}`);
    return;
  }

  if (cmd === 'detect') {
    const detected = detectProject(rootDir);
    if (asJson) {
      console.log(JSON.stringify(detected, null, 2));
      return;
    }
    console.log(`Diretório: ${detected.rootDir}`);
    console.log(`Stacks: ${detected.stacks.length ? detected.stacks.join(', ') : 'nenhuma específica'}`);
    console.log('Ferramentas disponíveis:');
    for (const [name, info] of Object.entries(detected.tools)) {
      if (info.installed) {
        console.log(`  ✓ ${name}${info.version ? ` (${info.version})` : ''}`);
      } else {
        console.log(`  · ${name} (ausente)`);
      }
    }
    return;
  }

  if (cmd === 'doctor') {
    const detected = detectProject(rootDir);
    const harnesses = validateHarnesses(rootDir);
    const gitignoreRes = checkGitignore(rootDir, detected);
    const ledgerCheck = verifyLedger(rootDir);
    const hasConstitution = fs.existsSync(path.join(rootDir, 'docs', 'constitution.md'));
    const hasSteering = fs.existsSync(path.join(rootDir, 'docs', 'steering.md'));
    const hasSpec = fs.existsSync(path.join(rootDir, 'docs', 'specs', '00-spec.md'));
    const modelsStatus = inspectModelsDocument(rootDir);
    const hasDecisionHistory = fs.existsSync(path.join(rootDir, 'docs', 'specs', '02-decision-history.md'));
    const hooksExist = isGitRepo(rootDir)
      ? fs.existsSync(path.join(rootDir, '.git', 'hooks', 'pre-commit'))
      : null;

    const healthy =
      harnesses.findings.every((f) => f.severity !== 'HIGH' && f.severity !== 'CRITICAL') &&
      harnesses.syncState.synced &&
      gitignoreRes.status === 'pass' &&
      ledgerCheck.valid;

    const payload = {
      status: healthy ? 'pass' : 'fail',
      version: VERSION,
      nodeVersion: process.versions.node,
      stacks: detected.stacks,
      skillsCount: harnesses.skills.length,
      validSkills: harnesses.skills.filter((s) => s.valid).length,
      claudeSync: harnesses.syncState,
      gitignoreStatus: gitignoreRes.status,
      hasConstitution,
      hasSteering,
      hasSpec,
      hasModels: modelsStatus.exists,
      modelsComplete: modelsStatus.complete,
      hasDecisionHistory,
      ledger: ledgerCheck,
      hooksInstalled: hooksExist,
      findings: [...gitignoreRes.findings, ...harnesses.findings],
    };

    if (asJson) {
      console.log(JSON.stringify(payload, null, 2));
    } else {
      console.log(`=== Alicerce Doctor v${VERSION} (${payload.status.toUpperCase()}) ===`);
      console.log(`Node.js: ${payload.nodeVersion}`);
      console.log(`Stacks: ${payload.stacks.join(', ') || 'nenhuma'}`);
      console.log(`Skills válidas: ${payload.validSkills}/${payload.skillsCount}`);
      console.log(`Claude sync: ${payload.claudeSync.synced ? 'OK' : 'FALHA'} (${payload.claudeSync.detail})`);
      console.log(`.gitignore: ${payload.gitignoreStatus.toUpperCase()}`);
      console.log(`Constituição / Steering: ${hasConstitution ? 'OK' : 'ausente'} / ${hasSteering ? 'OK' : 'ausente'}`);
      console.log(`Spec / Modelos / Decisões: ${hasSpec ? 'OK' : 'ausente'} / ${modelsStatus.complete ? 'OK' : modelsStatus.exists ? 'parcial' : 'ausente'} / ${hasDecisionHistory ? 'OK' : 'ausente'}`);
      console.log(`Evidence Ledger: ${ledgerCheck.valid ? 'ÍNTEGRO' : 'CORROMPIDO'} (${ledgerCheck.totalEntries} registros, ${ledgerCheck.tokensSavedTotal} tokens economizados)`);
      if (hooksExist !== null) {
        console.log(`Git pre-commit hook: ${hooksExist ? 'instalado' : 'ausente'}`);
      }
      if (payload.findings.length > 0) {
        console.log('\nObservações:');
        for (const f of payload.findings) {
          console.log(`  - [${f.severity}] ${f.file}: ${f.message}`);
        }
      }
    }
    process.exitCode = healthy ? 0 : 1;
    return;
  }

  if (cmd === 'sync-harnesses') {
    const checkOnly = Boolean(flags.check);
    const res = syncHarnesses(rootDir, { checkOnly });
    const blocking = res.findings.filter(
      (f) => f.severity === 'CRITICAL' || f.severity === 'HIGH'
    );
    const ok = res.syncState.synced && blocking.length === 0;

    if (asJson) {
      console.log(JSON.stringify({ status: ok ? 'pass' : 'fail', ...res }, null, 2));
    } else {
      console.log(`Multi-Harness Sync: ${ok ? 'OK' : 'FALHA'} (${res.syncState.detail})`);
      console.log(`Skills válidas: ${res.skills.filter((s) => s.valid).length}/${res.skills.length}`);
      for (const f of res.findings) {
        console.log(`  - [${f.severity}] ${f.file}: ${f.message}`);
      }
    }
    process.exitCode = ok ? 0 : 1;
    return;
  }

  if (cmd === 'check') {
    const target = positionals[1];
    const detected = detectProject(rootDir, { includeVersions: false });
    let result;
    if (target === 'secrets') {
      result = checkSecrets(rootDir, { staged: Boolean(flags.staged) });
    } else if (target === 'gitignore') {
      result = checkGitignore(rootDir, detected);
    } else if (target === 'security') {
      result = checkSecurity(rootDir, detected, { deep: Boolean(flags.deep) });
    } else if (target === 'compat') {
      result = checkCompatibility(rootDir, detected);
    } else if (target === 'tests') {
      result = checkTests(rootDir, detected);
    } else {
      console.error('Uso: alicerce check <secrets|gitignore|security|compat|tests>');
      process.exitCode = 2;
      return;
    }

    if (asJson) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printCheckResult(result);
    }
    process.exitCode = result.status === 'pass' ? 0 : 1;
    return;
  }

  if (cmd === 'gate') {
    const profile = positionals[1] || 'all';
    if (!GATE_PROFILES.includes(profile)) {
      console.error(`Perfil inválido "${profile}". Use: ${GATE_PROFILES.join(', ')}`);
      process.exitCode = 2;
      return;
    }

    const report = runGate(rootDir, profile, { deep: Boolean(flags.deep) });
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`=== Alicerce Gate [${report.profile}] -> ${report.status.toUpperCase()} (${report.durationMs}ms) ===`);
      console.log(
        `Resumo: CRITICAL=${report.summary.critical} HIGH=${report.summary.high} MEDIUM=${report.summary.medium} INFO=${report.summary.info}`
      );
      for (const c of report.checks) {
        printCheckResult(c);
      }
      console.log('\nRelatório salvo em .alicerce/reports/latest.json (registrado no Ledger SHA-256).');
    }
    process.exitCode = report.status === 'pass' ? 0 : 1;
    return;
  }

  if (cmd === 'feature') {
    const sub = positionals[1] || 'list';
    if (sub === 'list') {
      const features = listFeatures(rootDir);
      if (asJson) {
        console.log(JSON.stringify({ features }, null, 2));
      } else if (features.length === 0) {
        console.log('Nenhuma feature em docs/specs/<slug>/ ainda. Crie com: alicerce feature new <slug>');
      } else {
        for (const f of features) {
          console.log(`- ${f.slug} [${f.status.toUpperCase()}] EARS=${f.earsCount} tasks=${f.tasks.completed}/${f.tasks.total} (${f.percent}%)`);
        }
      }
      return;
    }
    if (sub === 'new') {
      const slug = positionals[2];
      const res = createFeature(rootDir, slug, {
        title: flags.title,
        dryRun: Boolean(flags['dry-run']),
        force: Boolean(flags.force),
      });
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(
          res.dryRun
            ? `[DRY-RUN] Plano para feature "${res.slug}":`
            : `Feature "${res.slug}" criada em ${res.featureDir}:`
        );
        for (const p of res.planned) console.log(`  - ${p.action}: ${p.path}`);
      }
      return;
    }
    if (sub === 'verify') {
      const slug = positionals[2];
      const res = verifyFeature(rootDir, slug);
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`Feature "${res.slug}": ${res.status.toUpperCase()} | EARS=${res.earsCount} | Clarifications=${res.clarifications} | Tasks=${res.tasks.completed}/${res.tasks.total}`);
        for (const f of res.findings) console.log(`  - [${f.severity}] ${f.file}: ${f.message}`);
      }
      process.exitCode = res.status === 'pass' ? 0 : 1;
      return;
    }
    console.error('Uso: alicerce feature <new|list|verify> [slug]');
    process.exitCode = 2;
    return;
  }

  if (cmd === 'sdd') {
    const sub = positionals[1];
    if (sub === 'new' && positionals[2]) {
      const res = createMicroSpec(rootDir, positionals[2], { force: Boolean(flags.force) });
      console.log(JSON.stringify(res, null, 2));
      process.exitCode = res.created || !flags.strict ? 0 : 1;
      return;
    }
    console.error('Uso: alicerce sdd new <caminho> [--force]');
    process.exitCode = 2;
    return;
  }

  if (cmd === 'context') {
    const targetPath = positionals[1] || '.';
    const budget = flags.budget ? Number(flags.budget) : 4000;
    const pack = buildContextPack(rootDir, targetPath, {
      feature: flags.feature || null,
      budget,
    });
    if (asJson) {
      console.log(JSON.stringify(pack, null, 2));
      return;
    }
    console.log(`=== Context Pack para "${pack.target}" ===`);
    console.log(
      `Tokens estimados: ${pack.totalTokensEst} / ${pack.budget} (${pack.withinBudget ? 'DENTRO DO BUDGET' : `EXCEDE em ${pack.overflowTokens}`})`
    );
    console.log('Fontes carregadas:');
    for (const s of pack.sources) {
      console.log(`  - [${s.kind}] ${s.path} (~${s.tokensEst} tokens)`);
    }
    if (flags.print) {
      console.log('\n' + pack.promptText);
    }
    return;
  }

  if (cmd === 'spec') {
    const sub = positionals[1] || 'analyze';
    if (sub === 'analyze') {
      const report = analyzeSpecs(rootDir);
      if (asJson) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        const s = report.summary;
        const m = s.modelsPresent;
        console.log(`=== Spec Analyze -> ${report.status.toUpperCase()} ===`);
        console.log(
          `Requisitos: ${report.requirementsCount} (Obrigatórios=${s.mandatoryCount}, Opcionais=${s.optionalCount}, RF=${s.functionalCount}, RNF=${s.nonFunctionalCount}, DOM=${s.domainCount})`
        );
        console.log(
          `Cobertura MUST: ${report.mustCoveredCount}/${report.mustRequirementsCount} (${report.coveragePercent}%) | Deve fazer=${s.shouldDoCount} | Não deve fazer=${s.mustNotDoCount} | Ambiguidades=${report.ambiguitiesCount}`
        );
        console.log(
          `Modelos (01-models.md): Casos de Uso=${m.useCases ? 'OK' : 'PENDENTE'} | Classes=${m.classDiagram ? 'OK' : 'PENDENTE'} | DER=${m.der ? 'OK' : 'PENDENTE'} | MER=${m.mer ? 'OK' : 'PENDENTE'}`
        );
        for (const f of report.findings) {
          console.log(`  - [${f.severity}] ${f.file}: ${f.message}`);
          if (f.remediation) console.log(`    Ação: ${f.remediation}`);
        }
      }
      process.exitCode = report.status === 'pass' ? 0 : 1;
      return;
    }
    if (sub === 'summary') {
      const report = analyzeSpecs(rootDir);
      const s = report.summary;
      const m = s.modelsPresent;
      if (asJson) {
        console.log(JSON.stringify({ status: report.status, summary: s }, null, 2));
        return;
      }
      console.log('=== Resumo dos Requisitos Levantados (Padrão Sommerville) ===');
      console.log(`Total de Requisitos: ${s.total} (Obrigatórios=${s.mandatoryCount} | Opcionais=${s.optionalCount})`);
      console.log(`Classificação: RF=${s.functionalCount} | RNF=${s.nonFunctionalCount} | Domínio=${s.domainCount}`);
      console.log(`Fronteira do Sistema: DEVE fazer=${s.shouldDoCount} | NÃO deve fazer=${s.mustNotDoCount}`);
      console.log(
        `Modelagem (docs/specs/01-models.md): Casos de Uso=${m.useCases ? 'OK' : 'PENDENTE'} | Classes=${m.classDiagram ? 'OK' : 'PENDENTE'} | DER=${m.der ? 'OK' : 'PENDENTE'} | MER=${m.mer ? 'OK' : 'PENDENTE'}`
      );
      console.log(`Histórico de Decisões (02-decision-history.md): ${s.decisionHistoryExists ? 'OK' : 'PENDENTE'}`);
      if (s.requirements.length > 0) {
        console.log('\nRequisitos:');
        for (const r of s.requirements) {
          console.log(`  - [${r.id}] (${r.category} | ${r.obligation} | ${r.priority}) ${r.title}`);
        }
      }
      if (s.shouldDoItems.length > 0) {
        console.log('\nO que o sistema DEVE fazer:');
        for (const item of s.shouldDoItems) console.log(`  + ${item}`);
      }
      if (s.mustNotDoItems.length > 0) {
        console.log('\nO que o sistema NÃO deve fazer:');
        for (const item of s.mustNotDoItems) console.log(`  - ${item}`);
      }
      return;
    }
    console.error('Uso: alicerce spec <analyze|summary> [--json]');
    process.exitCode = 2;
    return;
  }

  if (cmd === 'ledger') {
    const sub = positionals[1] || 'list';
    if (sub === 'verify') {
      const res = verifyLedger(rootDir);
      if (asJson) console.log(JSON.stringify(res, null, 2));
      else {
        console.log(`Evidence Ledger: ${res.valid ? 'ÍNTEGRO' : 'CORROMPIDO'} | Registros=${res.totalEntries} | Tokens economizados=${res.tokensSavedTotal}`);
        for (const e of res.errors) console.log(`  - Linha ${e.line}: ${e.message}`);
      }
      process.exitCode = res.valid ? 0 : 1;
      return;
    }
    if (sub === 'stats') {
      const res = verifyLedger(rootDir);
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    const entries = readLedger(rootDir, { limit: Number(flags.limit || 25) });
    console.log(JSON.stringify({ entries }, null, 2));
    return;
  }

  if (cmd === 'guard') {
    const commandStr = positionals.slice(1).join(' ');
    const res = evaluateCommand(commandStr);
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`[${res.decision}] (${res.rule}) ${res.reason}`);
    }
    process.exitCode = res.decision === 'BLOCK' ? 1 : 0;
    return;
  }

  if (cmd === 'compact') {
    const cmdTokens = passthrough.length > 0 ? passthrough : positionals.slice(1);
    if (cmdTokens.length === 0) {
      console.error('Uso: alicerce compact [--max-lines 40] -- <comando> [args...]');
      process.exitCode = 2;
      return;
    }
    const res = runCompacted(cmdTokens[0], cmdTokens.slice(1), {
      cwd: rootDir,
      maxLines: Number(flags['max-lines'] || 40),
    });
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(res.output);
      console.error(
        `\n[alicerce compact] ${res.rawTokensEst} -> ${res.compactTokensEst} tokens (-${res.savedPercent}%, economizados ~${res.savedTokensEst})`
      );
    }
    process.exitCode = res.status;
    return;
  }

  if (cmd === 'worktree') {
    const sub = positionals[1] || 'list';
    if (sub === 'list') {
      const items = listWorktrees(rootDir);
      console.log(JSON.stringify({ worktrees: items }, null, 2));
      return;
    }
    if (sub === 'start') {
      const taskId = positionals[2];
      const res = startWorktree(rootDir, taskId, { base: flags.base || 'HEAD' });
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    if (sub === 'finish') {
      const taskId = positionals[2];
      const res = finishWorktree(rootDir, taskId, {
        remove: Boolean(flags.remove),
        skipGate: Boolean(flags['skip-gate']),
      });
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    if (sub === 'clean') {
      const res = cleanWorktrees(rootDir);
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    console.error('Uso: alicerce worktree <start|list|finish|clean> [TASK-ID]');
    process.exitCode = 2;
    return;
  }

  if (cmd === 'kanban') {
    const sub = positionals[1] || 'list';
    if (sub === 'list') {
      const kb = loadKanban(rootDir);
      if (asJson) {
        console.log(JSON.stringify(kb, null, 2));
        return;
      }
      console.log(`Kanban: ${kb.projectName} (${kb.tasks.length} tarefas)`);
      for (const col of kb.columns) {
        const items = kb.tasks.filter((t) => t.column === col);
        const limit = kb.policies?.wipLimits?.[col];
        const wipInfo = limit && col !== 'done' ? ` WIP ${items.length}/${limit}` : ` (${items.length})`;
        console.log(`\n[${getColumnLabel(col)}]${wipInfo}`);
        for (const t of items) {
          const reqs = t.reqIds?.length ? ` (${t.reqIds.join(', ')})` : '';
          const deps = t.blockedBy?.length ? ` [blockedBy: ${t.blockedBy.join(',')}]` : '';
          console.log(`  - ${t.id} [${t.priority}/${String(t.size || 's').toUpperCase()}] ${t.title}${reqs}${deps}`);
        }
      }
      return;
    }
    if (sub === 'stats') {
      const kb = loadKanban(rootDir);
      console.log(JSON.stringify(getKanbanStats(kb), null, 2));
      return;
    }
    if (sub === 'add') {
      const task = addTask(rootDir, {
        title: flags.title || positionals.slice(2).join(' '),
        description: flags.description || '',
        column: flags.column || 'backlog',
        priority: flags.priority || 'medium',
        size: flags.size || 's',
        phase: flags.phase || 'implement',
        req: flags.req || '',
        blockedBy: flags['blocked-by'] || '',
        force: Boolean(flags.force),
      });
      console.log(JSON.stringify(task, null, 2));
      return;
    }
    if (sub === 'move') {
      const id = positionals[2];
      const col = positionals[3];
      const task = moveTask(rootDir, id, col, { force: Boolean(flags.force) });
      console.log(JSON.stringify(task, null, 2));
      return;
    }
    if (sub === 'approve') {
      const id = positionals[2];
      const task = approveTask(rootDir, id, {
        reviewer: flags.reviewer || 'human',
        moveToDone: Boolean(flags.done),
      });
      console.log(JSON.stringify(task, null, 2));
      return;
    }
    if (sub === 'escalate') {
      const id = positionals[2];
      const task = escalateTask(rootDir, id, { reason: flags.reason || '' });
      console.log(JSON.stringify(task, null, 2));
      return;
    }
    if (sub === 'sync-github') {
      const direction = flags.push ? 'push' : flags.pull ? 'pull' : 'both';
      const res = syncKanbanWithGithub(rootDir, {
        dryRun: Boolean(flags['dry-run']),
        direction,
      });
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    if (sub === 'sync-git') {
      const res = syncKanbanFromGitCommit(rootDir, {
        commitMessage: flags.message || null,
      });
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else if (res.updated.length > 0) {
        for (const u of res.updated) {
          console.log(`[alicerce kanban] ${u.taskId}: ${u.from} -> ${u.to} (${u.hash || 'commit'})`);
        }
      }
      return;
    }
    console.error('Uso: alicerce kanban <list|stats|add|move|approve|escalate|sync-github|sync-git>');
    process.exitCode = 2;
    return;
  }

  if (cmd === 'studio') {
    const port = Number(flags.port || process.env.ALICERCE_PORT || 4173);
    const host = String(flags.host || process.env.ALICERCE_HOST || '127.0.0.1');
    await startStudioServer(rootDir, { host, port });
    return;
  }

  console.error(`Comando desconhecido: ${cmd}`);
  printHelp();
  process.exitCode = 2;
}

main().catch((err) => {
  console.error(`Erro no Alicerce: ${err.message}`);
  process.exitCode = 1;
});
