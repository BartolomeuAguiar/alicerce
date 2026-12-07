import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContextPack } from '../core/context.mjs';
import { detectProject } from '../core/detector.mjs';
import { createFeature, listFeatures, verifyFeature } from '../core/features.mjs';
import { runGate } from '../core/gates.mjs';
import { evaluateCommand } from '../core/guard.mjs';
import { listSkills, validateHarnesses } from '../core/harnesses.mjs';
import {
  addTask,
  approveTask,
  deleteTask,
  escalateTask,
  getKanbanStats,
  loadKanban,
  updateTask,
} from '../core/kanban.mjs';
import { readLedger, verifyLedger } from '../core/ledger.mjs';
import { analyzeSpecs } from '../core/spec-analyzer.mjs';
import { ensureDir, readJsonSafe, writeJsonPretty } from '../core/utils.mjs';
import { listWorktrees } from '../core/worktree.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, 'public');

const MAX_BODY_BYTES = 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload excede o limite de 1 MB.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('JSON inválido no corpo da requisição.'), { statusCode: 400 }));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function getDefaultSpec(rootDir) {
  return {
    projectName: path.basename(path.resolve(rootDir)),
    updatedAt: null,
    blocks: {
      purposeAndPain: '',
      audienceAndSuccess: '',
      rulesAndNegativeScope: '',
      prioritiesAndRequirements: '',
      designAndNfrs: '',
    },
    requirements: [],
  };
}

function renderSpecMarkdown(spec) {
  const b = spec.blocks || {};
  const reqRows =
    Array.isArray(spec.requirements) && spec.requirements.length > 0
      ? spec.requirements
          .map(
            (r) =>
              `| ${r.id || 'REQ-01'} | ${r.title || '-'} | ${r.priority || 'MUST'} | ${r.acceptance || '-'} |`
          )
          .join('\n')
      : '| REQ-01 | Funcionalidade principal | MUST | Critério verificável |';

  return `# Especificação do Projeto — ${spec.projectName || 'Projeto SDD'}

> Gerado/atualizado pelo Alicerce Studio em ${spec.updatedAt || new Date().toISOString()}

## 1. Propósito e Dor
${b.purposeAndPain || '_Pendente de preenchimento._'}

## 2. Público-Alvo e Critério de Sucesso
${b.audienceAndSuccess || '_Pendente de preenchimento._'}

## 3. Regras de Negócio e Escopo Negativo
${b.rulesAndNegativeScope || '_Pendente de preenchimento._'}

## 4. Requisitos e Prioridades (MoSCoW)

| ID | Requisito | Prioridade | Critério de Aceitação Verificável |
| :--- | :--- | :--- | :--- |
${reqRows}

${b.prioritiesAndRequirements ? `### Notas de Prioridade\n${b.prioritiesAndRequirements}\n` : ''}
## 5. Visual, Stack e Requisitos Não-Funcionais (NFRs)
${b.designAndNfrs || '_Pendente de preenchimento._'}
`;
}

function serveStatic(reqPath, res) {
  let decoded;
  try {
    decoded = decodeURIComponent(reqPath);
  } catch {
    res.writeHead(400, SECURITY_HEADERS);
    res.end('Bad Request');
    return;
  }

  if (decoded.includes('..') || decoded.includes('\0')) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('Forbidden');
    return;
  }

  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, rel);

  if (resolved !== PUBLIC_DIR && !resolved.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    res.writeHead(404, SECURITY_HEADERS);
    res.end('Not Found');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': mime,
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(resolved).pipe(res);
}

export function createStudioServer(rootDir) {
  const resolvedRoot = path.resolve(rootDir);

  return http.createServer(async (req, res) => {
    const rawUrl = req.url || '/';
    const rawPathOnly = rawUrl.split('?')[0];

    if (rawPathOnly.includes('..')) {
      res.writeHead(403, SECURITY_HEADERS);
      res.end('Forbidden');
      return;
    }

    const url = new URL(rawUrl, 'http://127.0.0.1');
    const pathname = url.pathname;
    const method = req.method || 'GET';

    try {
      // Overview
      if (pathname === '/api/overview' && method === 'GET') {
        const detected = detectProject(resolvedRoot, { includeVersions: true });
        const harnesses = validateHarnesses(resolvedRoot);
        const kanban = loadKanban(resolvedRoot);
        const latestReport = readJsonSafe(
          path.join(resolvedRoot, '.alicerce', 'reports', 'latest.json'),
          null
        );
        const ledgerSummary = verifyLedger(resolvedRoot);
        const featuresCount = listFeatures(resolvedRoot).length;

        sendJson(res, 200, {
          projectName: path.basename(resolvedRoot),
          rootDir: resolvedRoot,
          stacks: detected.stacks,
          tools: detected.tools,
          harnesses: {
            skillsCount: harnesses.skills.length,
            validSkills: harnesses.skills.filter((s) => s.valid).length,
            claudeSync: harnesses.syncState,
            findingsCount: harnesses.findings.length,
          },
          kanbanStats: getKanbanStats(kanban),
          featuresCount,
          ledgerSummary,
          latestReport,
        });
        return;
      }

      // Spec principal & analyze
      if (pathname === '/api/spec' && method === 'GET') {
        const specPath = path.join(resolvedRoot, '.alicerce', 'spec.json');
        const spec = readJsonSafe(specPath, getDefaultSpec(resolvedRoot));
        const specMdPath = path.join(resolvedRoot, 'docs', 'specs', '00-spec.md');
        const markdown = fs.existsSync(specMdPath) ? fs.readFileSync(specMdPath, 'utf8') : '';
        sendJson(res, 200, { spec, markdown });
        return;
      }

      if (pathname === '/api/spec' && method === 'POST') {
        const body = await readJsonBody(req);
        const current = readJsonSafe(
          path.join(resolvedRoot, '.alicerce', 'spec.json'),
          getDefaultSpec(resolvedRoot)
        );
        const nextSpec = {
          ...current,
          projectName: String(body.projectName || current.projectName || path.basename(resolvedRoot)).trim(),
          updatedAt: new Date().toISOString(),
          blocks: {
            ...current.blocks,
            ...(body.blocks || {}),
          },
          requirements: Array.isArray(body.requirements) ? body.requirements : current.requirements,
        };

        writeJsonPretty(path.join(resolvedRoot, '.alicerce', 'spec.json'), nextSpec);
        const specMdPath = path.join(resolvedRoot, 'docs', 'specs', '00-spec.md');
        ensureDir(path.dirname(specMdPath));
        const markdown = renderSpecMarkdown(nextSpec);
        fs.writeFileSync(specMdPath, markdown, 'utf8');

        sendJson(res, 200, { spec: nextSpec, markdown });
        return;
      }

      if (pathname === '/api/spec/analyze' && method === 'GET') {
        const analysis = analyzeSpecs(resolvedRoot);
        sendJson(res, 200, analysis);
        return;
      }

      // Features (Specly EARS)
      if (pathname === '/api/features' && method === 'GET') {
        sendJson(res, 200, { features: listFeatures(resolvedRoot) });
        return;
      }

      if (pathname === '/api/features' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = createFeature(resolvedRoot, body.slug, {
          title: body.title,
          dryRun: Boolean(body.dryRun),
          force: Boolean(body.force),
        });
        sendJson(res, result.dryRun ? 200 : 201, {
          result,
          features: listFeatures(resolvedRoot),
        });
        return;
      }

      const featVerifyMatch = pathname.match(/^\/api\/features\/([a-z0-9-]+)\/verify$/);
      if (featVerifyMatch && method === 'GET') {
        const verification = verifyFeature(resolvedRoot, featVerifyMatch[1]);
        sendJson(res, 200, { verification });
        return;
      }

      // Context Pack (.sdd + budget)
      if (pathname === '/api/context' && method === 'GET') {
        const target = url.searchParams.get('target') || '.';
        const feature = url.searchParams.get('feature') || null;
        const budget = Number(url.searchParams.get('budget') || 4000);
        try {
          const pack = buildContextPack(resolvedRoot, target, { feature, budget });
          sendJson(res, 200, { pack });
        } catch (err) {
          if (err.message?.includes('Acesso negado')) {
            sendError(res, 403, err.message);
          } else {
            throw err;
          }
        }
        return;
      }

      // Kanban v2
      if (pathname === '/api/kanban' && method === 'GET') {
        const kanban = loadKanban(resolvedRoot);
        sendJson(res, 200, { kanban, stats: getKanbanStats(kanban) });
        return;
      }

      if (pathname === '/api/kanban/tasks' && method === 'POST') {
        const body = await readJsonBody(req);
        const task = addTask(resolvedRoot, body);
        const kanban = loadKanban(resolvedRoot);
        sendJson(res, 201, { task, kanban, stats: getKanbanStats(kanban) });
        return;
      }

      const approveMatch = pathname.match(/^\/api\/kanban\/tasks\/([A-Za-z0-9_-]+)\/approve$/);
      if (approveMatch && method === 'POST') {
        const body = await readJsonBody(req);
        const task = approveTask(resolvedRoot, approveMatch[1], {
          reviewer: body.reviewer || 'human',
          moveToDone: Boolean(body.moveToDone),
        });
        const kanban = loadKanban(resolvedRoot);
        sendJson(res, 200, { task, kanban, stats: getKanbanStats(kanban) });
        return;
      }

      const escalateMatch = pathname.match(/^\/api\/kanban\/tasks\/([A-Za-z0-9_-]+)\/escalate$/);
      if (escalateMatch && method === 'POST') {
        const body = await readJsonBody(req);
        const task = escalateTask(resolvedRoot, escalateMatch[1], {
          reason: body.reason || '',
        });
        const kanban = loadKanban(resolvedRoot);
        sendJson(res, 200, { task, kanban, stats: getKanbanStats(kanban) });
        return;
      }

      const taskMatch = pathname.match(/^\/api\/kanban\/tasks\/([A-Za-z0-9_-]+)$/);
      if (taskMatch && method === 'PATCH') {
        const body = await readJsonBody(req);
        const task = updateTask(resolvedRoot, taskMatch[1], body);
        const kanban = loadKanban(resolvedRoot);
        sendJson(res, 200, { task, kanban, stats: getKanbanStats(kanban) });
        return;
      }

      if (taskMatch && method === 'DELETE') {
        deleteTask(resolvedRoot, taskMatch[1]);
        const kanban = loadKanban(resolvedRoot);
        sendJson(res, 200, { deleted: taskMatch[1], kanban, stats: getKanbanStats(kanban) });
        return;
      }

      // Reports, Gates, Ledger, Guard, Worktrees, Skills
      if (pathname === '/api/reports/latest' && method === 'GET') {
        const latest = readJsonSafe(
          path.join(resolvedRoot, '.alicerce', 'reports', 'latest.json'),
          null
        );
        sendJson(res, 200, { report: latest });
        return;
      }

      if (pathname === '/api/gates/run' && method === 'POST') {
        const body = await readJsonBody(req);
        const profile = ['pre-commit', 'pre-push', 'all'].includes(body.profile)
          ? body.profile
          : 'all';
        const report = runGate(resolvedRoot, profile, { deep: Boolean(body.deep) });
        sendJson(res, 200, { report, ledgerSummary: verifyLedger(resolvedRoot) });
        return;
      }

      if (pathname === '/api/ledger' && method === 'GET') {
        sendJson(res, 200, {
          verification: verifyLedger(resolvedRoot),
          entries: readLedger(resolvedRoot, { limit: 30 }),
        });
        return;
      }

      if (pathname === '/api/guard/check' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = evaluateCommand(body.command || '');
        sendJson(res, 200, { result });
        return;
      }

      if (pathname === '/api/worktrees' && method === 'GET') {
        sendJson(res, 200, { worktrees: listWorktrees(resolvedRoot) });
        return;
      }

      if (pathname === '/api/skills' && method === 'GET') {
        const skills = listSkills(resolvedRoot);
        sendJson(res, 200, { skills });
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendError(res, 404, 'Endpoint não encontrado.');
        return;
      }

      serveStatic(pathname, res);
    } catch (err) {
      const status = err.statusCode || (err.message?.includes('não encontrada') ? 404 : 400);
      sendError(res, status, err.message || 'Erro interno no servidor.');
    }
  });
}

export function startStudioServer(rootDir, { host = '127.0.0.1', port = 4173 } = {}) {
  const server = createStudioServer(rootDir);
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`Alicerce Studio v2 ativo em http://${host}:${actualPort}`);
      console.log(`Projeto monitorado: ${path.resolve(rootDir)}`);
      resolve({ server, host, port: actualPort });
    });
  });
}
