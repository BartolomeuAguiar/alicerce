import fs from 'node:fs';
import path from 'node:path';
import { runTool } from '../runner.mjs';
import { SEVERITY } from '../utils.mjs';

export function checkTests(rootDir, detected = null) {
  const start = Date.now();

  if (process.env.ALICERCE_IN_TEST_RUNNER === '1') {
    return {
      name: 'tests',
      status: 'pass',
      skipped: true,
      durationMs: Date.now() - start,
      executed: [],
      findings: [
        {
          severity: SEVERITY.INFO,
          rule: 'tests-recursion-guard',
          file: '.',
          message: 'Execução recursiva de suíte ignorada (ALICERCE_IN_TEST_RUNNER=1).',
          remediation: 'Comportamento esperado durante execução dentro de outra suíte de testes.',
        },
      ],
    };
  }

  const stacks = detected?.stacks || [];
  const tools = detected?.tools || {};
  const manifests = detected?.manifests || {};
  const findings = [];
  const executed = [];
  const childEnv = { ALICERCE_IN_TEST_RUNNER: '1' };

  // Node / TypeScript
  if (stacks.includes('node')) {
    const pkg = manifests.packageJson || {};
    const testScript = pkg.scripts?.test || '';
    const hasRealTestScript = testScript && !testScript.includes('no test specified');

    if (stacks.includes('typescript') && tools.tsc?.installed) {
      const res = runTool('tsc', ['--noEmit'], { cwd: rootDir, timeoutMs: 60000, env: childEnv });
      executed.push({ tool: 'tsc --noEmit', status: res.status, durationMs: res.durationMs });
      if (res.status !== 0) {
        findings.push({
          severity: SEVERITY.HIGH,
          rule: 'tests-tsc-failed',
          file: 'tsconfig.json',
          message: `Typecheck (tsc --noEmit) falhou:\n${(res.stdout || res.stderr).slice(0, 600)}`,
          remediation: 'Corrija os erros de tipo TypeScript apontados.',
        });
      }
    }

    const hasEslintConfig = ['eslint.config.js', 'eslint.config.mjs', '.eslintrc.json', '.eslintrc.js'].some(
      (f) => fs.existsSync(path.join(rootDir, f))
    );
    if (hasEslintConfig && tools.eslint?.installed) {
      const res = runTool('eslint', ['.'], { cwd: rootDir, timeoutMs: 60000, env: childEnv });
      executed.push({ tool: 'eslint .', status: res.status, durationMs: res.durationMs });
      if (res.status !== 0) {
        findings.push({
          severity: SEVERITY.HIGH,
          rule: 'tests-eslint-failed',
          file: '.',
          message: `Lint (eslint) falhou:\n${(res.stdout || res.stderr).slice(0, 600)}`,
          remediation: 'Corrija os erros apontados pelo ESLint.',
        });
      }
    }

    if (hasRealTestScript && tools.npm?.installed) {
      const res = runTool('npm', ['test'], { cwd: rootDir, timeoutMs: 120000, env: childEnv });
      executed.push({ tool: 'npm test', status: res.status, durationMs: res.durationMs });
      if (res.status !== 0) {
        findings.push({
          severity: SEVERITY.CRITICAL,
          rule: 'tests-npm-test-failed',
          file: 'package.json',
          message: `Suíte npm test falhou:\n${(res.stdout || res.stderr).slice(0, 800)}`,
          remediation: 'Investigue e corrija os testes que falharam.',
        });
      }
    } else if (!hasRealTestScript) {
      findings.push({
        severity: SEVERITY.MEDIUM,
        rule: 'tests-missing-npm-script',
        file: 'package.json',
        message: 'Nenhum script "test" automatizado configurado em package.json.',
        remediation: 'Configure "test": "node --test" (ou Vitest/Jest) e escreva testes.',
      });
    }
  }

  // Python
  if (stacks.includes('python')) {
    if (tools.ruff?.installed) {
      const res = runTool('ruff', ['check', '.'], { cwd: rootDir, timeoutMs: 30000, env: childEnv });
      executed.push({ tool: 'ruff check .', status: res.status, durationMs: res.durationMs });
      if (res.status !== 0) {
        findings.push({
          severity: SEVERITY.HIGH,
          rule: 'tests-ruff-failed',
          file: '.',
          message: `Ruff lint falhou:\n${(res.stdout || res.stderr).slice(0, 600)}`,
          remediation: 'Corrija os problemas reportados pelo Ruff.',
        });
      }
    }

    if (tools.pytest?.installed) {
      const res = runTool('pytest', ['-q'], { cwd: rootDir, timeoutMs: 90000, env: childEnv });
      // pytest exit code 5 significa "no tests collected"
      if (res.status !== 5) {
        executed.push({ tool: 'pytest -q', status: res.status, durationMs: res.durationMs });
        if (res.status !== 0) {
          findings.push({
            severity: SEVERITY.CRITICAL,
            rule: 'tests-pytest-failed',
            file: '.',
            message: `Suíte pytest falhou:\n${(res.stdout || res.stderr).slice(0, 800)}`,
            remediation: 'Corrija os testes Python que falharam.',
          });
        }
      }
    }
  }

  // Go
  if (stacks.includes('go') && tools.go?.installed) {
    const vetRes = runTool('go', ['vet', './...'], { cwd: rootDir, timeoutMs: 60000, env: childEnv });
    executed.push({ tool: 'go vet ./...', status: vetRes.status, durationMs: vetRes.durationMs });
    if (vetRes.status !== 0) {
      findings.push({
        severity: SEVERITY.HIGH,
        rule: 'tests-go-vet-failed',
        file: 'go.mod',
        message: `go vet falhou:\n${(vetRes.stdout || vetRes.stderr).slice(0, 600)}`,
        remediation: 'Corrija os problemas apontados pelo go vet.',
      });
    }

    const testRes = runTool('go', ['test', './...'], { cwd: rootDir, timeoutMs: 120000, env: childEnv });
    executed.push({ tool: 'go test ./...', status: testRes.status, durationMs: testRes.durationMs });
    if (testRes.status !== 0) {
      findings.push({
        severity: SEVERITY.CRITICAL,
        rule: 'tests-go-test-failed',
        file: 'go.mod',
        message: `go test falhou:\n${(testRes.stdout || testRes.stderr).slice(0, 800)}`,
        remediation: 'Corrija os testes Go que falharam.',
      });
    }
  }

  const failed = findings.some(
    (f) => f.severity === SEVERITY.CRITICAL || f.severity === SEVERITY.HIGH
  );

  return {
    name: 'tests',
    status: failed ? 'fail' : 'pass',
    durationMs: Date.now() - start,
    executed,
    findings,
  };
}
