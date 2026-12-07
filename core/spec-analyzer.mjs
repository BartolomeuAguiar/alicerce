import fs from 'node:fs';
import path from 'node:path';
import { loadKanban } from './kanban.mjs';
import { countBlockingFindings, SEVERITY } from './utils.mjs';

const CLARIFY_REGEX = /\[NEEDS CLARIFICATION[^\]]*\]|\bTBD\b|\?\?\?/gi;
const EARS_REGEX = /\b(?:WHEN|IF|WHILE|WHERE)\b.*\b(?:SHALL|DEVE)\b/i;

function extractRequirementsFromSpec(raw, fileRel) {
  const reqs = new Map();
  for (const line of raw.split(/\r?\n/)) {
    // Tabela markdown: | REQ-01 | ... | MUST | ... |
    const tableMatch = line.match(/^\|\s*(REQ-[A-Z0-9-]+)\s*\|([^|]*)\|([^|]*)\|/);
    if (tableMatch) {
      const id = tableMatch[1].trim();
      const prioRaw = tableMatch[3].trim().toUpperCase();
      const priority = ['MUST', 'SHOULD', 'COULD', 'WONT', "WON'T"].includes(prioRaw)
        ? prioRaw
        : 'MUST';
      reqs.set(id, { id, priority, file: fileRel });
      continue;
    }

    // Bullet EARS: - **REQ-AUTH-01 (MUST)**: WHEN ...
    const bulletMatch = line.match(/\b(REQ-[A-Z0-9-]+)\b(?:\s*\((MUST|SHOULD|COULD|WONT)\))?/i);
    if (bulletMatch) {
      const id = bulletMatch[1].toUpperCase();
      const priority = (bulletMatch[2] || 'MUST').toUpperCase();
      if (!reqs.has(id)) {
        reqs.set(id, { id, priority, file: fileRel });
      }
    }
  }
  return reqs;
}

export function analyzeSpecs(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const specsDir = path.join(resolvedRoot, 'docs', 'specs');
  const rootSpecPath = path.join(specsDir, '00-spec.md');
  const findings = [];

  const allReqs = new Map();
  let ambiguitiesCount = 0;
  let featuresCount = 0;

  if (!fs.existsSync(rootSpecPath)) {
    findings.push({
      severity: SEVERITY.HIGH,
      rule: 'spec-missing-root',
      file: 'docs/specs/00-spec.md',
      message: 'Especificação principal docs/specs/00-spec.md não encontrada.',
      remediation: 'Execute "alicerce init ." ou use o Planejador SDD no Studio.',
    });
  } else {
    const raw = fs.readFileSync(rootSpecPath, 'utf8');
    const matches = raw.match(CLARIFY_REGEX) || [];
    if (matches.length > 0) {
      ambiguitiesCount += matches.length;
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'spec-open-clarification',
        file: 'docs/specs/00-spec.md',
        message: `${matches.length} marcador(es) de ambiguidade em aberto (${matches.slice(0, 3).join(', ')}).`,
        remediation: 'Use a skill sdd-clarify para resolver as ambiguidades antes de implementar.',
      });
    }
    for (const [id, info] of extractRequirementsFromSpec(raw, 'docs/specs/00-spec.md')) {
      allReqs.set(id, info);
    }
  }

  if (fs.existsSync(specsDir)) {
    for (const entry of fs.readdirSync(specsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const featReqPath = path.join(specsDir, entry.name, 'requirements.md');
      if (!fs.existsSync(featReqPath)) continue;
      featuresCount++;

      const rel = `docs/specs/${entry.name}/requirements.md`;
      const raw = fs.readFileSync(featReqPath, 'utf8');

      const matches = raw.match(CLARIFY_REGEX) || [];
      if (matches.length > 0) {
        ambiguitiesCount += matches.length;
        findings.push({
          severity: SEVERITY.HIGH,
          rule: 'spec-open-clarification',
          file: rel,
          message: `${matches.length} ambiguidade(s) em aberto na feature "${entry.name}".`,
          remediation: 'Clarifique todos os [NEEDS CLARIFICATION] e TBD em requirements.md.',
        });
      }

      const hasEars = raw.split(/\r?\n/).some((line) => EARS_REGEX.test(line));
      if (!hasEars) {
        findings.push({
          severity: SEVERITY.MEDIUM,
          rule: 'spec-missing-ears',
          file: rel,
          message: `Feature "${entry.name}" sem critérios testáveis no padrão EARS (WHEN/IF ... SHALL).`,
          remediation: 'Reescreva os critérios de aceitação no padrão EARS.',
        });
      }

      for (const [id, info] of extractRequirementsFromSpec(raw, rel)) {
        allReqs.set(id, info);
      }
    }
  }

  const kanban = loadKanban(resolvedRoot);
  const referencedReqIds = new Set();

  for (const task of kanban.tasks) {
    for (const reqId of task.reqIds || []) {
      const normalized = String(reqId).trim().toUpperCase();
      if (!normalized) continue;
      referencedReqIds.add(normalized);
      if (allReqs.size > 0 && !allReqs.has(normalized)) {
        findings.push({
          severity: SEVERITY.MEDIUM,
          rule: 'spec-orphan-task-req',
          file: '.alicerce/kanban.json',
          message: `Tarefa ${task.id} referencia "${normalized}", que não está declarado nas specs.`,
          remediation: 'Adicione o requisito na spec correspondente ou corrija o ID na tarefa.',
        });
      }
    }
  }

  let mustTotal = 0;
  let mustCovered = 0;

  for (const req of allReqs.values()) {
    if (req.priority === 'MUST') {
      mustTotal++;
      if (referencedReqIds.has(req.id)) {
        mustCovered++;
      } else {
        findings.push({
          severity: SEVERITY.MEDIUM,
          rule: 'spec-req-untracked',
          file: req.file,
          message: `Requisito MUST "${req.id}" ainda não possui tarefa vinculada no Kanban.`,
          remediation: `Crie uma tarefa com "alicerce kanban add --title '...' --req ${req.id}".`,
        });
      }
    }
  }

  const coveragePercent = mustTotal > 0 ? Math.round((mustCovered / mustTotal) * 100) : 100;
  const blocking = countBlockingFindings(findings);

  return {
    status: blocking > 0 ? 'fail' : 'pass',
    requirementsCount: allReqs.size,
    mustRequirementsCount: mustTotal,
    mustCoveredCount: mustCovered,
    coveragePercent,
    featuresCount,
    ambiguitiesCount,
    findings,
  };
}
