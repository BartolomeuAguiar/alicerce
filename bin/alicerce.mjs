#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCompatibility } from '../core/checks/compatibility.mjs';
import { checkGitignore } from '../core/checks/gitignore.mjs';
import { checkSecrets } from '../core/checks/secrets.mjs';
import { checkSecurity } from '../core/checks/security.mjs';
import { checkTests } from '../core/checks/tests.mjs';
import { detectProject } from '../core/detector.mjs';
import { GATE_PROFILES, runGate } from '../core/gates.mjs';
import { syncHarnesses, validateHarnesses } from '../core/harnesses.mjs';
import { addTask, getColumnLabel, getKanbanStats, loadKanban, moveTask } from '../core/kanban.mjs';
import { initScaffold } from '../core/scaffold.mjs';
import { isGitRepo } from '../core/utils.mjs';
import { startStudioServer } from '../studio/server.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_PATH = path.resolve(__dirname, '..', 'package.json');
const VERSION = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8')).version;

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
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

  return { positionals, flags };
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

Comandos:
  init [dir] [--force] [--no-hooks]     Inicializa o scaffold SDD em um diretório
  doctor [--json]                       Diagnostica ambiente, stacks e integridade multi-harness
  detect [--json]                       Lista stacks detectadas e ferramentas instaladas
  check <tipo> [--staged] [--deep]      Executa auditoria específica:
                                        secrets | gitignore | security | compat | tests
  gate [pre-commit|pre-push|all]        Executa portão de qualidade (padrão: all)
  sync-harnesses [--check] [--json]     Valida e sincroniza .agents/skills e .claude/skills
  kanban <list|add|move|stats>          Gerencia o quadro Kanban (.alicerce/kanban.json)
  studio [--port 4173] [--host 127.0.0.1] Inicia a interface web local do Alicerce Studio
  help                                  Mostra esta ajuda
  --version                             Mostra a versão`);
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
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
    console.log(`Alicerce inicializado em: ${res.targetDir}`);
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
    const hooksExist = isGitRepo(rootDir)
      ? fs.existsSync(path.join(rootDir, '.git', 'hooks', 'pre-commit'))
      : null;

    const healthy =
      harnesses.findings.every((f) => f.severity !== 'HIGH' && f.severity !== 'CRITICAL') &&
      harnesses.syncState.synced &&
      gitignoreRes.status === 'pass';

    const payload = {
      status: healthy ? 'pass' : 'fail',
      nodeVersion: process.versions.node,
      stacks: detected.stacks,
      skillsCount: harnesses.skills.length,
      validSkills: harnesses.skills.filter((s) => s.valid).length,
      claudeSync: harnesses.syncState,
      gitignoreStatus: gitignoreRes.status,
      hooksInstalled: hooksExist,
      findings: [...gitignoreRes.findings, ...harnesses.findings],
    };

    if (asJson) {
      console.log(JSON.stringify(payload, null, 2));
    } else {
      console.log(`=== Alicerce Doctor (${payload.status.toUpperCase()}) ===`);
      console.log(`Node.js: ${payload.nodeVersion}`);
      console.log(`Stacks: ${payload.stacks.join(', ') || 'nenhuma'}`);
      console.log(`Skills válidas: ${payload.validSkills}/${payload.skillsCount}`);
      console.log(`Claude sync: ${payload.claudeSync.synced ? 'OK' : 'FALHA'} (${payload.claudeSync.detail})`);
      console.log(`.gitignore: ${payload.gitignoreStatus.toUpperCase()}`);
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
      console.log('\nRelatório salvo em .alicerce/reports/latest.json');
    }
    process.exitCode = report.status === 'pass' ? 0 : 1;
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
        console.log(`\n[${getColumnLabel(col)}] (${items.length})`);
        for (const t of items) {
          const reqs = t.reqIds?.length ? ` (${t.reqIds.join(', ')})` : '';
          console.log(`  - ${t.id} [${t.priority}] ${t.title}${reqs}`);
        }
      }
      return;
    }
    if (sub === 'stats') {
      const kb = loadKanban(rootDir);
      const stats = getKanbanStats(kb);
      console.log(JSON.stringify(stats, null, 2));
      return;
    }
    if (sub === 'add') {
      const task = addTask(rootDir, {
        title: flags.title || positionals.slice(2).join(' '),
        description: flags.description || '',
        column: flags.column || 'backlog',
        priority: flags.priority || 'medium',
        phase: flags.phase || 'implement',
        req: flags.req || '',
      });
      console.log(JSON.stringify(task, null, 2));
      return;
    }
    if (sub === 'move') {
      const id = positionals[2];
      const col = positionals[3];
      const task = moveTask(rootDir, id, col);
      console.log(JSON.stringify(task, null, 2));
      return;
    }
    console.error('Uso: alicerce kanban <list|stats|add|move>');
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
