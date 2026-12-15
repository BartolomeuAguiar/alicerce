import fs from 'node:fs';
import path from 'node:path';
import { loadKanban } from './kanban.mjs';
import { countBlockingFindings, SEVERITY } from './utils.mjs';

const CLARIFY_REGEX = /\[NEEDS CLARIFICATION[^\]]*\]|\bTBD\b|\?\?\?/gi;
const EARS_REGEX = /\b(?:WHEN|IF|WHILE|WHERE)\b.*\b(?:SHALL|DEVE)\b/i;

function normalizePriority(raw) {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === "WON'T" || upper === 'WONT') return 'WONT';
  if (['MUST', 'SHOULD', 'COULD', 'WONT'].includes(upper)) return upper;
  return 'MUST';
}

function normalizeObligation(raw, priority) {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper.includes('OBRIGAT')) return 'Obrigatório';
  if (upper.includes('OPCION') || upper.includes('DESEJ')) return 'Opcional';
  if (upper.includes('EXCLU') || upper.includes('NAO') || upper.includes('NÃO')) return 'Excluído';
  if (priority === 'MUST') return 'Obrigatório';
  if (priority === 'WONT') return 'Excluído';
  return 'Opcional';
}

function normalizeCategory(raw) {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'RNF' || upper.includes('NÃO-FUNCIONAL') || upper.includes('NAO-FUNCIONAL')) return 'RNF';
  if (upper === 'DOM' || upper.includes('DOMÍNIO') || upper.includes('DOMINIO')) return 'DOM';
  return 'RF';
}

function extractRequirementsFromSpec(raw, fileRel) {
  const reqs = new Map();
  const duplicates = new Set();
  for (const line of raw.split(/\r?\n/)) {
    // Tabela 6 colunas (Sommerville): | REQ-01 | RF | Obrigatório | Titulo | MUST | Critério |
    const sixColMatch = line.match(
      /^\|\s*(REQ-[A-Z0-9-]+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|/i
    );
    if (sixColMatch) {
      const id = sixColMatch[1].trim().toUpperCase();
      if (reqs.has(id)) duplicates.add(id);
      const category = normalizeCategory(sixColMatch[2]);
      const priority = normalizePriority(sixColMatch[5]);
      const obligation = normalizeObligation(sixColMatch[3], priority);
      const title = sixColMatch[4].trim();
      reqs.set(id, { id, category, obligation, title, priority, file: fileRel });
      continue;
    }

    // Tabela 4 colunas (legado): | REQ-01 | Titulo | MUST | Critério |
    const tableMatch = line.match(/^\|\s*(REQ-[A-Z0-9-]+)\s*\|([^|]*)\|([^|]*)\|/i);
    if (tableMatch) {
      const id = tableMatch[1].trim().toUpperCase();
      if (reqs.has(id)) duplicates.add(id);
      const title = tableMatch[2].trim();
      const priority = normalizePriority(tableMatch[3]);
      const obligation = normalizeObligation('', priority);
      reqs.set(id, { id, category: 'RF', obligation, title, priority, file: fileRel });
      continue;
    }

    // Bullet EARS: - **REQ-AUTH-01 (MUST)**: WHEN ...
    const bulletMatch = line.match(/\b(REQ-[A-Z0-9-]+)\b(?:\s*\((MUST|SHOULD|COULD|WONT)\))?/i);
    if (bulletMatch) {
      const id = bulletMatch[1].toUpperCase();
      const priority = normalizePriority(bulletMatch[2] || 'MUST');
      if (!reqs.has(id)) {
        reqs.set(id, {
          id,
          category: 'RF',
          obligation: normalizeObligation('', priority),
          title: id,
          priority,
          file: fileRel,
        });
      }
    }
  }
  return { reqs, duplicates };
}

function extractBoundaryLists(raw) {
  const shouldDo = [];
  const mustNotDo = [];
  let section = null;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^###\s+.*(N[ÃA]O\s+Deve\s+Fazer|Escopo\s+Negativo)/i.test(trimmed)) {
      section = 'mustNotDo';
      continue;
    }
    if (/^###\s+.*(DEVE\s+Fazer|Regras\s+Essenciais)/i.test(trimmed)) {
      section = 'shouldDo';
      continue;
    }
    if (/^##\s+/.test(trimmed) || /^###\s+/.test(trimmed)) {
      section = null;
      continue;
    }
    if (section && /^[-*]\s+/.test(trimmed)) {
      const item = trimmed.replace(/^[-*]\s+/, '').trim();
      if (!item || /^_.*_$/.test(item)) continue;
      if (section === 'shouldDo') shouldDo.push(item);
      if (section === 'mustNotDo') mustNotDo.push(item);
    }
  }

  return { shouldDo, mustNotDo };
}

export function inspectModelsDocument(rootDir) {
  const modelsPath = path.join(path.resolve(rootDir), 'docs', 'specs', '01-models.md');
  if (!fs.existsSync(modelsPath)) {
    return {
      exists: false,
      useCases: false,
      classDiagram: false,
      sequenceDiagram: false,
      stateDiagram: false,
      der: false,
      mer: false,
      complete: false,
    };
  }
  const raw = fs.readFileSync(modelsPath, 'utf8');
  const useCases = /casos?\s+de\s+uso/i.test(raw) && /flowchart|usecase/i.test(raw);
  const classDiagram = /diagrama\s+de\s+classes/i.test(raw) && /classDiagram/i.test(raw);
  const sequenceDiagram = /diagrama\s+de\s+sequ[êe]ncia/i.test(raw) && /sequenceDiagram/i.test(raw);
  const stateDiagram = /diagrama\s+de\s+estados/i.test(raw) && /stateDiagram/i.test(raw);
  const der = /diagrama\s+entidade[- ]relacionamento|\bDER\b/i.test(raw) && /erDiagram/i.test(raw);
  const mer = /modelo\s+entidade[- ]relacionamento|\bMER\b/i.test(raw) && /\|\s*Atributo\s*\|/i.test(raw);

  return {
    exists: true,
    useCases,
    classDiagram,
    sequenceDiagram,
    stateDiagram,
    der,
    mer,
    complete: useCases && classDiagram && der && mer,
  };
}

export function analyzeSpecs(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const specsDir = path.join(resolvedRoot, 'docs', 'specs');
  const rootSpecPath = path.join(specsDir, '00-spec.md');
  const findings = [];

  const allReqs = new Map();
  let ambiguitiesCount = 0;
  let featuresCount = 0;
  let boundary = { shouldDo: [], mustNotDo: [] };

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
    boundary = extractBoundaryLists(raw);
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
    const placeholderRegex = /_(?:Descreva a dor|O que o sistema entrega|Capacidade\/Regra essencial|Funcionalidade núcleo|Dado X, quando Y)[^_\n]*_/i;
    if (placeholderRegex.test(raw)) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'spec-template-placeholder',
        file: 'docs/specs/00-spec.md',
        message: 'A especificação ainda contém placeholders padrão do template não preenchidos.',
        remediation: 'Preencha os blocos ou use sdd-interview / Alicerce Studio para completar 00-spec.md.',
      });
    }
    const rootExtracted = extractRequirementsFromSpec(raw, 'docs/specs/00-spec.md');
    for (const dupId of rootExtracted.duplicates) {
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'spec-duplicate-req-id',
        file: 'docs/specs/00-spec.md',
        message: `Requisito duplicado "${dupId}" detectado em docs/specs/00-spec.md.`,
        remediation: 'Mantenha IDs únicos (REQ-01, REQ-02, ...) em toda a especificação.',
      });
    }
    for (const [id, info] of rootExtracted.reqs) {
      allReqs.set(id, info);
    }
  }

  const modelsPresent = inspectModelsDocument(resolvedRoot);
  if (!modelsPresent.exists) {
    findings.push({
      severity: SEVERITY.MEDIUM,
      rule: 'spec-missing-models',
      file: 'docs/specs/01-models.md',
      message: 'Modelagem de sistema (Casos de Uso, Classes, DER e MER) não encontrada em docs/specs/01-models.md.',
      remediation: 'Use a skill sdd-interview ou o Planejador SDD no Studio para gerar docs/specs/01-models.md.',
    });
  } else if (!modelsPresent.complete) {
    const missing = [];
    if (!modelsPresent.useCases) missing.push('Casos de Uso');
    if (!modelsPresent.classDiagram) missing.push('Diagrama de Classes');
    if (!modelsPresent.der) missing.push('DER');
    if (!modelsPresent.mer) missing.push('MER');
    findings.push({
      severity: SEVERITY.MEDIUM,
      rule: 'spec-incomplete-models',
      file: 'docs/specs/01-models.md',
      message: `Modelagem incompleta em docs/specs/01-models.md. Faltando: ${missing.join(', ')}.`,
      remediation: 'Complete os 4 artefatos de Sommerville (Casos de Uso, Classes, DER e MER).',
    });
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

      const featExtracted = extractRequirementsFromSpec(raw, rel);
      for (const dupId of featExtracted.duplicates) {
        findings.push({
          severity: SEVERITY.HIGH,
          rule: 'spec-duplicate-req-id',
          file: rel,
          message: `Requisito duplicado "${dupId}" detectado em ${rel}.`,
          remediation: 'Mantenha IDs únicos em toda a especificação.',
        });
      }
      for (const [id, info] of featExtracted.reqs) {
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
  let mandatoryCount = 0;
  let optionalCount = 0;
  let excludedReqCount = 0;
  let functionalCount = 0;
  let nonFunctionalCount = 0;
  let domainCount = 0;

  for (const req of allReqs.values()) {
    if (req.obligation === 'Obrigatório') mandatoryCount++;
    else if (req.obligation === 'Excluído') excludedReqCount++;
    else optionalCount++;

    if (req.category === 'RNF') nonFunctionalCount++;
    else if (req.category === 'DOM') domainCount++;
    else functionalCount++;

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
  const decisionHistoryExists = fs.existsSync(path.join(specsDir, '02-decision-history.md'));

  const summary = {
    total: allReqs.size,
    mandatoryCount,
    optionalCount,
    excludedCount: excludedReqCount + boundary.mustNotDo.length,
    shouldDoCount: boundary.shouldDo.length,
    mustNotDoCount: boundary.mustNotDo.length,
    functionalCount,
    nonFunctionalCount,
    domainCount,
    modelsPresent,
    decisionHistoryExists,
    requirements: Array.from(allReqs.values()),
    shouldDoItems: boundary.shouldDo,
    mustNotDoItems: boundary.mustNotDo,
  };

  return {
    status: blocking > 0 ? 'fail' : 'pass',
    requirementsCount: allReqs.size,
    mustRequirementsCount: mustTotal,
    mustCoveredCount: mustCovered,
    coveragePercent,
    featuresCount,
    ambiguitiesCount,
    summary,
    findings,
  };
}
