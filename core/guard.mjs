import { SEVERITY } from './utils.mjs';

const BLOCK_RULES = [
  {
    rule: 'guard-rm-root',
    severity: SEVERITY.CRITICAL,
    regex: /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|--recursive\s+--force)\s+(?:\/(?:\s|$|\*)|~(?:\/|\s|$)|\$HOME\b|\.git\b)/i,
    reason: 'Remoção recursiva forçada de diretório crítico (/, ~, $HOME ou .git) bloqueada.',
  },
  {
    rule: 'guard-curl-pipe-shell',
    severity: SEVERITY.CRITICAL,
    regex: /\b(?:curl|wget)\b[^|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/i,
    reason: 'Execução remota direta via curl/wget | shell é bloqueada pelo guardrail de segurança.',
  },
  {
    rule: 'guard-force-push-protected',
    severity: SEVERITY.CRITICAL,
    regex: /\bgit\s+push\b(?=[^\n]*(?:\s-f\b|\s--force\b))(?!.*--force-with-lease)[^\n]*\b(?:main|master)\b/i,
    reason: 'git push --force em main/master bloqueado (use branch de feature ou --force-with-lease em branch própria).',
  },
  {
    rule: 'guard-env-exfil',
    severity: SEVERITY.CRITICAL,
    regex: /\b(?:cat|head|tail|less|more|sed|awk)\b[^\n]*?(?:\.env(?:\.(?!example\b|sample\b|template\b|dist\b)[a-zA-Z0-9_-]+)?(?:\s|$|['"])|\.ssh\/id_(?:rsa|ed25519))/i,
    reason: 'Leitura direta de .env real ou chave privada SSH bloqueada para evitar vazamento no contexto do agente.',
  },
  {
    rule: 'guard-env-pipe-network',
    severity: SEVERITY.CRITICAL,
    regex: /\b(?:printenv|env)\b[^|]*\|\s*(?:curl|wget|nc|ncat)\b/i,
    reason: 'Exfiltração de variáveis de ambiente pela rede bloqueada.',
  },
  {
    rule: 'guard-chmod-777',
    severity: SEVERITY.HIGH,
    regex: /\bchmod\s+(?:-R\s+)?0?777\b/i,
    reason: 'Permissão aberta chmod 777 bloqueada; use permissões mínimas (ex.: 755 ou 644).',
  },
  {
    rule: 'guard-base64-exec',
    severity: SEVERITY.CRITICAL,
    regex: /\bbase64\s+(?:-d|--decode)\b[^|]*\|\s*(?:sh|bash|zsh)\b/i,
    reason: 'Decodificação e execução direta via shell bloqueada.',
  },
];

const WARN_RULES = [
  {
    rule: 'guard-git-reset-hard',
    severity: SEVERITY.MEDIUM,
    regex: /\bgit\s+reset\s+--hard\b/i,
    reason: 'git reset --hard descarta alterações locais não commitadas; confirme antes de executar.',
  },
  {
    rule: 'guard-git-checkout-all',
    severity: SEVERITY.MEDIUM,
    regex: /\bgit\s+checkout\s+--\s+\./i,
    reason: 'git checkout -- . reverte todo o working tree.',
  },
  {
    rule: 'guard-docker-prune-all',
    severity: SEVERITY.MEDIUM,
    regex: /\bdocker\s+system\s+prune\s+-a\b/i,
    reason: 'docker system prune -a remove imagens e caches não utilizados.',
  },
];

export function evaluateCommand(commandText) {
  const cmd = String(commandText || '').trim();
  if (!cmd) {
    return {
      decision: 'BLOCK',
      severity: SEVERITY.HIGH,
      rule: 'guard-empty-command',
      reason: 'Comando vazio não pode ser executado.',
      command: cmd,
    };
  }

  for (const r of BLOCK_RULES) {
    if (r.regex.test(cmd)) {
      return {
        decision: 'BLOCK',
        severity: r.severity,
        rule: r.rule,
        reason: r.reason,
        command: cmd,
      };
    }
  }

  for (const r of WARN_RULES) {
    if (r.regex.test(cmd)) {
      return {
        decision: 'WARN',
        severity: r.severity,
        rule: r.rule,
        reason: r.reason,
        command: cmd,
      };
    }
  }

  return {
    decision: 'ALLOW',
    severity: SEVERITY.INFO,
    rule: 'guard-allow',
    reason: 'Comando permitido pelas regras de segurança.',
    command: cmd,
  };
}
