/**
 * Guarda do dry-run de migration: o draft roda dentro de `BEGIN; ... ROLLBACK;`.
 * Se o draft contiver qualquer comando que encerre ou reabra a transação
 * (COMMIT TRANSACTION, END, ROLLBACK, ABORT, START TRANSACTION, COMMIT AND CHAIN…)
 * ou um meta-comando do psql (\c, \!, \i, \gexec…), o restante do script rodaria fora do
 * invólucro e o ROLLBACK final não protegeria o banco.
 *
 * Só `BEGIN;` e `COMMIT;` em começo de linha são aceitos (o dry-run os neutraliza em SAVEPOINT).
 * Falha fechado: na dúvida, recusa.
 */

const IDENT_CHAR = /[\p{L}\p{N}_$]/u;

/**
 * Divide o SQL nos trechos que o Postgres enxerga: código, comentário (`--`, `/* *\/` aninhado),
 * texto `'…'`/`E'…'`, identificador `"…"` e corpo `$tag$…$tag$`. A ordem é a do texto: um `/*`
 * dentro de um literal não abre comentário, e um `'` dentro de um comentário não abre texto.
 * @returns {{type:'code'|'line'|'block'|'string'|'ident'|'dollar',start:number,end:number,tag?:string}[]}
 */
export function lexSql(sql) {
  const tokens = [];
  const n = sql.length;
  let i = 0;
  let codeStart = 0;
  const push = (type, start, end, tag) => {
    if (start > codeStart) tokens.push({ type: 'code', start: codeStart, end: start });
    tokens.push(tag ? { type, start, end, tag } : { type, start, end });
    codeStart = end;
  };
  while (i < n) {
    const c = sql[i];
    const next = sql[i + 1];
    const start = i;
    if (c === '-' && next === '-') {
      while (i < n && sql[i] !== '\n') i++;
      push('line', start, i);
      continue;
    }
    if (c === '/' && next === '*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') { depth++; i += 2; }
        else if (sql[i] === '*' && sql[i + 1] === '/') { depth--; i += 2; }
        else i++;
      }
      push('block', start, i);
      continue;
    }
    // `$` colado a um identificador (`a$b$`) faz parte do nome, não abre corpo.
    if (c === '$' && !IDENT_CHAR.test(sql[i - 1] ?? '')) {
      const m = /^\$([\p{L}_][\p{L}\p{N}_]*)?\$/u.exec(sql.slice(i));
      if (m) {
        const tag = m[0];
        const close = sql.indexOf(tag, i + tag.length);
        i = close === -1 ? n : close + tag.length;
        push('dollar', start, i, tag);
        continue;
      }
    }
    if (c === "'" || c === '"') {
      // E'...' aceita \' ; strings comuns só aceitam '' como escape.
      const escapes = c === "'" && /[eE]/.test(sql[i - 1] ?? '') && !IDENT_CHAR.test(sql[i - 2] ?? '');
      i++;
      while (i < n) {
        if (escapes && sql[i] === '\\') { i += 2; continue; }
        if (sql[i] === c) {
          if (sql[i + 1] === c) { i += 2; continue; }
          break;
        }
        i++;
      }
      i = Math.min(i + 1, n);
      push(c === "'" ? 'string' : 'ident', start, i);
      continue;
    }
    i++;
  }
  if (n > codeStart) tokens.push({ type: 'code', start: codeStart, end: n });
  return tokens;
}

/** Remove comentários, strings, identificadores entre aspas e corpos `$tag$…$tag$`. */
export function maskSqlNoise(sql) {
  const filler = { line: '', block: ' ', string: "''", ident: '""', dollar: "''" };
  return lexSql(sql)
    .map((t) => (t.type === 'code' ? sql.slice(t.start, t.end) : filler[t.type]))
    .join('');
}

/**
 * Só os comentários saem, inclusive os de dentro de corpos `$tag$…$tag$` (que também são código).
 * Textos e identificadores ficam como estão.
 */
export function stripSqlComments(sql) {
  return lexSql(sql)
    .map((t) => {
      if (t.type === 'line') return '';
      if (t.type === 'block') return ' ';
      const text = sql.slice(t.start, t.end);
      if (t.type !== 'dollar') return text;
      const closed = text.length >= t.tag.length * 2 && text.endsWith(t.tag);
      const body = text.slice(t.tag.length, closed ? -t.tag.length : undefined);
      return `${t.tag}${stripSqlComments(body)}${closed ? t.tag : ''}`;
    })
    .join('');
}

const CONTROL_RE =
  /^(begin|commit|end|abort|rollback|start\s+transaction|prepare\s+transaction)\b/i;

/**
 * `BEGIN;` e `COMMIT;` no começo de uma linha viram SAVEPOINT/RELEASE, para o draft não
 * encerrar o `BEGIN … ROLLBACK` do dry-run.
 */
export function neutralizeBeginCommit(sql) {
  return sql
    .replace(/^\s*BEGIN\s*;/gim, 'SAVEPOINT dry_run_draft;')
    .replace(/^\s*COMMIT\s*;/gim, 'RELEASE SAVEPOINT dry_run_draft;');
}

/**
 * Confere o texto JÁ neutralizado: o `BEGIN`/`COMMIT` que a substituição não alcançou
 * (`SELECT 1; COMMIT;`, `COMMIT /* fim *\/;`) continua ali e é recusado.
 * @returns {string[]} descrições das violações (vazio = draft seguro para o dry-run).
 */
export function findTransactionControl(sql) {
  const masked = maskSqlNoise(neutralizeBeginCommit(sql));
  const problems = [];
  // Fora de texto e comentário, `\` só existe como meta-comando do psql, em qualquer coluna.
  if (masked.includes('\\')) problems.push('meta-comando do psql (\\…)');
  for (const raw of masked.split(';')) {
    const stmt = raw.replace(/\s+/g, ' ').trim();
    if (!stmt) continue;
    if (/^rollback\s+to\b/i.test(stmt)) continue;
    if (/^(savepoint|release)\b/i.test(stmt)) continue;
    if (CONTROL_RE.test(stmt)) problems.push(stmt.slice(0, 60));
  }
  return problems;
}
