import path from 'node:path';
import { checkCompatibility } from './checks/compatibility.mjs';
import { checkGitignore } from './checks/gitignore.mjs';
import { checkSecrets } from './checks/secrets.mjs';
import { checkSecurity } from './checks/security.mjs';
import { checkTests } from './checks/tests.mjs';
import { detectProject } from './detector.mjs';
import { appendLedgerEntry } from './ledger.mjs';
import { SEVERITY, writeJsonPretty } from './utils.mjs';

export const GATE_PROFILES = ['pre-commit', 'pre-push', 'all'];

export function summarizeFindings(checks) {
  const counts = {
    critical: 0,
    high: 0,
    medium: 0,
    info: 0,
    total: 0,
  };

  for (const check of checks) {
    for (const f of check.findings || []) {
      counts.total++;
      if (f.severity === SEVERITY.CRITICAL) counts.critical++;
      else if (f.severity === SEVERITY.HIGH) counts.high++;
      else if (f.severity === SEVERITY.MEDIUM) counts.medium++;
      else counts.info++;
    }
  }
  return counts;
}

export function runGate(rootDir, profile = 'all', options = {}) {
  if (!GATE_PROFILES.includes(profile)) {
    throw new Error(`Perfil de gate inválido "${profile}". Use: ${GATE_PROFILES.join(', ')}`);
  }

  const start = Date.now();
  const detected = detectProject(rootDir, { includeVersions: false });
  const checks = [];

  if (profile === 'pre-commit') {
    checks.push(checkSecrets(rootDir, { staged: true }));
    checks.push(checkGitignore(rootDir, detected));
  } else if (profile === 'pre-push') {
    checks.push(checkSecrets(rootDir, { staged: false }));
    checks.push(checkGitignore(rootDir, detected));
    checks.push(checkCompatibility(rootDir, detected));
    checks.push(checkTests(rootDir, detected));
  } else {
    checks.push(checkSecrets(rootDir, { staged: false }));
    checks.push(checkGitignore(rootDir, detected));
    checks.push(checkSecurity(rootDir, detected, { deep: Boolean(options.deep) }));
    checks.push(checkCompatibility(rootDir, detected));
    checks.push(checkTests(rootDir, detected));
  }

  const counts = summarizeFindings(checks);
  const anyFailed = checks.some((c) => c.status === 'fail');
  const passed = !anyFailed && counts.critical === 0 && counts.high === 0;

  const report = {
    version: 1,
    profile,
    rootDir,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - start,
    status: passed ? 'pass' : 'fail',
    stacks: detected.stacks,
    summary: counts,
    checks,
  };

  if (options.persist !== false) {
    const reportPath = path.join(rootDir, '.alicerce', 'reports', 'latest.json');
    try {
      writeJsonPretty(reportPath, report);
      appendLedgerEntry(rootDir, {
        type: 'gate',
        status: report.status,
        summary: `Gate ${profile}: ${report.status}`,
        meta: {
          profile,
          durationMs: report.durationMs,
          summary: report.summary,
        },
      });
    } catch {
      // ignore if read-only dir
    }
  }

  return report;
}
