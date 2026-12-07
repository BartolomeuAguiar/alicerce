import { evaluateCommand } from './guard.mjs';
import { appendLedgerEntry } from './ledger.mjs';
import { runTool } from './runner.mjs';
import { estimateTokens } from './utils.mjs';

function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return String(text || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
}

function isTestCommand(cmd, args) {
  const joined = `${cmd} ${args.join(' ')}`.toLowerCase();
  return (
    joined.includes('--test') ||
    joined.includes('npm test') ||
    joined.includes('pytest') ||
    joined.includes('go test') ||
    joined.includes('vitest') ||
    joined.includes('jest')
  );
}

function isGitCommand(cmd, args) {
  return cmd === 'git' && ['status', 'diff', 'log'].includes(args[0]);
}

function compactLinesGeneric(lines, maxLines) {
  const deduped = [];
  let repeatCount = 0;
  for (const line of lines) {
    if (deduped.length > 0 && deduped[deduped.length - 1] === line) {
      repeatCount++;
    } else {
      if (repeatCount > 0) {
        deduped.push(`... (${repeatCount} linha(s) repetida(s) omitida(s))`);
        repeatCount = 0;
      }
      deduped.push(line);
    }
  }
  if (repeatCount > 0) {
    deduped.push(`... (${repeatCount} linha(s) repetida(s) omitida(s))`);
  }

  if (deduped.length <= maxLines) {
    return deduped.join('\n');
  }

  const headCount = Math.max(1, Math.ceil(maxLines * 0.6));
  const tailCount = Math.max(1, maxLines - headCount - 1);
  const omitted = deduped.length - headCount - tailCount;
  return [
    ...deduped.slice(0, headCount),
    `... (+${omitted} linhas omitidas pelo compactador)`,
    ...deduped.slice(deduped.length - tailCount),
  ].join('\n');
}

export function compactOutput(cmd, args = [], { stdout = '', stderr = '', status = 0, maxLines = 40 } = {}) {
  const rawCombined = [stdout, stderr].filter(Boolean).join('\n').trim();
  const cleaned = stripAnsi(rawCombined);
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l, idx, arr) => !(l === '' && arr[idx - 1] === ''));

  let compacted;

  if (isTestCommand(cmd, args)) {
    if (status === 0) {
      const summaryLines = lines.filter((l) =>
        /^(?:# (?:tests|suites|pass|fail|cancelled|skipped|todo|duration_ms)\b|ok\s+\S+\s+(?:\d+(?:\.\d+)?m?s|\(cached\))|\d+\s+passed|Test Files\s+\d+|PASS\b|=== PASS)/i.test(
          l.trim()
        )
      );
      if (summaryLines.length > 0) {
        compacted = [
          `[PASS] ${cmd} ${args.join(' ')}`.trim(),
          ...summaryLines.slice(0, maxLines),
        ].join('\n');
      }
    } else {
      const failLines = lines.filter((l) =>
        /(not ok|fail|error|assertion|expected|actual|traceback|panic:)/i.test(l)
      );
      if (failLines.length > 0) {
        compacted = [
          `[FAIL exit=${status}] ${cmd} ${args.join(' ')}`.trim(),
          ...failLines.slice(0, maxLines),
        ].join('\n');
      }
    }
  } else if (isGitCommand(cmd, args)) {
    const filtered = lines.filter((l) => !/^index [0-9a-f]+\.\.[0-9a-f]+/i.test(l));
    compacted = compactLinesGeneric(filtered, maxLines);
  }

  if (!compacted) {
    compacted = compactLinesGeneric(lines, maxLines);
  }

  const rawChars = rawCombined.length;
  const compactChars = compacted.length;
  const rawTokensEst = estimateTokens(rawCombined);
  const compactTokensEst = estimateTokens(compacted);
  const savedTokensEst = Math.max(0, rawTokensEst - compactTokensEst);
  const savedPercent = rawTokensEst > 0 ? Math.round((savedTokensEst / rawTokensEst) * 100) : 0;

  return {
    output: compacted,
    rawChars,
    compactChars,
    rawTokensEst,
    compactTokensEst,
    savedTokensEst,
    savedPercent,
  };
}

export function runCompacted(
  cmd,
  args = [],
  { cwd = process.cwd(), maxLines = 40, timeoutMs = 60000, persistLedger = true } = {}
) {
  const fullCmd = [cmd, ...args].join(' ').trim();
  const guard = evaluateCommand(fullCmd);

  if (guard.decision === 'BLOCK') {
    if (persistLedger) {
      try {
        appendLedgerEntry(cwd, {
          type: 'guard-block',
          status: 'blocked',
          summary: `Comando bloqueado: ${fullCmd}`,
          meta: { rule: guard.rule, reason: guard.reason },
        });
      } catch {
        // ignore if read-only
      }
    }
    return {
      blocked: true,
      guard,
      status: 126,
      output: `[BLOCKED: ${guard.rule}] ${guard.reason}`,
      rawTokensEst: 0,
      compactTokensEst: 0,
      savedTokensEst: 0,
      savedPercent: 0,
    };
  }

  const res = runTool(cmd, args, { cwd, timeoutMs });
  const compacted = compactOutput(cmd, args, {
    stdout: res.stdout,
    stderr: res.stderr,
    status: res.status,
    maxLines,
  });

  if (persistLedger) {
    try {
      appendLedgerEntry(cwd, {
        type: 'compact',
        status: res.status === 0 ? 'pass' : 'fail',
        summary: `Compact ${fullCmd} (-${compacted.savedPercent}% tokens)`,
        meta: {
          cmd: fullCmd,
          exitStatus: res.status,
          rawTokensEst: compacted.rawTokensEst,
          compactTokensEst: compacted.compactTokensEst,
          tokensSaved: compacted.savedTokensEst,
          savedPercent: compacted.savedPercent,
        },
      });
    } catch {
      // ignore if read-only
    }
  }

  return {
    blocked: false,
    guard,
    status: res.status,
    durationMs: res.durationMs,
    ...compacted,
  };
}
