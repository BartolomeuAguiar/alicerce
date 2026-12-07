import { spawnSync } from 'node:child_process';

export function runTool(cmd, args = [], { cwd = process.cwd(), timeoutMs = 60000, env = null } = {}) {
  const start = Date.now();
  const mergedEnv = env ? { ...process.env, ...env } : process.env;

  const result = spawnSync(cmd, args, {
    cwd,
    env: mergedEnv,
    encoding: 'utf8',
    timeout: timeoutMs,
    shell: false,
    maxBuffer: 8 * 1024 * 1024,
  });

  const durationMs = Date.now() - start;
  const notFound = Boolean(result.error && result.error.code === 'ENOENT');

  return {
    cmd,
    args,
    status: result.status ?? (notFound ? 127 : 1),
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.error || null,
    notFound,
    timedOut: Boolean(result.error && result.error.code === 'ETIMEDOUT'),
    durationMs,
  };
}

export function commandExists(name) {
  const probe = process.platform === 'win32' ? 'where' : 'which';
  const res = runTool(probe, [name], { timeoutMs: 5000 });
  return !res.notFound && res.status === 0;
}

export function getToolVersion(cmd, args = ['--version']) {
  const res = runTool(cmd, args, { timeoutMs: 5000 });
  if (res.notFound || res.status !== 0) return null;
  const text = `${res.stdout}\n${res.stderr}`.trim().split(/\r?\n/)[0] || '';
  return text.trim() || null;
}
