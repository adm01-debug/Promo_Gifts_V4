/**
 * Leitura das mudanças de GRANT de coluna que as migrations de uma branch
 * fazem em `public` (E118i, regra de PR).
 *
 * Por que existe: o `public-views-drift` compara o contrato com o banco de
 * PRODUÇÃO. Uma branch que fecha a leitura de colunas de visitante (revoga o
 * SELECT por coluna de `anon`) só passaria a ficar verde depois de aplicada —
 * e aplicar exige estar na main. Isso fecha o gate num círculo em que a PR
 * nunca junta. A regra de PR aceita APENAS a coluna que a migration da própria
 * PR fecha, e o CI prova o resultado no banco descartável (aplicar a migration
 * e conferir que o visitante não lê). Na main a regra de PR não vale: o gate
 * continua reprovando se a produção estiver aberta.
 *
 * O parser é deliberadamente conservador: só enxerga `REVOKE`/`GRANT` de
 * SELECT (tabela inteira ou lista de colunas) em tabela `public`. Qualquer
 * forma que ele não entenda continua sendo diferença e reprova o gate.

 * O padrão do repositório é allowlist: `REVOKE SELECT ON TABLE t FROM anon;`
 * seguido de `GRANT SELECT (colunas) ON t TO anon;`. Nesse caso as colunas
 * fechadas são todas menos as permitidas, e é isso que é devolvido.
 */

const IDENT = '[A-Za-z_][A-Za-z0-9_$]*';
const RE_TABLE = new RegExp(`^(?:public\\.)?(${IDENT})$`, 'i');

/** Tira comentários de linha (`-- ...`) sem mexer em conteúdo entre aspas. */
export function stripSqlComments(sql) {
  return sql
    .split('\n')
    .map((line) => {
      let inString = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === "'") inString = !inString;
        else if (!inString && ch === '-' && line[i + 1] === '-') return line.slice(0, i);
      }
      return line;
    })
    .join('\n');
}

const splitTopLevel = (text) => text.split(',').map((t) => t.trim()).filter(Boolean);

/**
 * Extrai as mudanças de GRANT por coluna.
 * @returns {Array<{action:'revoke'|'grant', table:string, role:string, columns:string[]}>}
 */
export function parseColumnGrants(sql) {
  const clean = stripSqlComments(sql);
  const out = [];
  const head = /\b(revoke|grant)\s+select\b/gi;
  let h;
  while ((h = head.exec(clean)) !== null) {
    const action = h[1].toLowerCase() === 'revoke' ? 'revoke' : 'grant';
    let i = h.index + h[0].length;
    // pula espacos e le a lista de colunas entre parenteses, se houver
    while (i < clean.length && /\s/.test(clean[i])) i += 1;
    let columns = ['*'];
    if (clean[i] === '(') {
      const close = clean.indexOf(')', i);
      if (close === -1) continue;
      columns = splitTopLevel(clean.slice(i + 1, close).replace(/\s+/g, ' '))
        .filter((c) => new RegExp(`^${IDENT}$`).test(c));
      i = close + 1;
    }
    // o resto da instrucao vai ate o ponto e virgula fora de parenteses
    let j = i;
    let depth = 0;
    for (; j < clean.length; j += 1) {
      const ch = clean[j];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      else if (ch === ';' && depth <= 0) break;
    }
    if (j >= clean.length) continue;
    const tail = clean.slice(i, j).replace(/\s+/g, ' ').trim();
    const rest = /^on\s+(?:table\s+)?((?:public\.)?[A-Za-z_][A-Za-z0-9_$]*)\s+(from|to)\s+(.+)$/i.exec(tail);
    const tableMatch = rest ? RE_TABLE.exec(rest[1]) : null;
    if (!tableMatch || columns.length === 0) continue;
    for (const role of splitTopLevel(rest[3].toLowerCase())) {
      if (!new RegExp(`^(${IDENT}|public)$`).test(role)) continue;
      out.push({ action, table: tableMatch[1], role, columns });
    }
    head.lastIndex = j;
  }
  return out;
}

/**
 * Fecha a leitura: revoga do visitante e não devolve depois.
 * @returns {Array<{table:string, columns:string[]}>} colunas fechadas por tabela
 */
export function closedAnonColumns(sql) {
  const closed = new Map();
  for (const g of parseColumnGrants(sql)) {
    if (g.role !== 'anon') continue;
    const key = g.table;
    const set = closed.get(key) ?? new Set();
    if (g.action === 'revoke') {
      // REVOKE de tabela inteira abre a allowlist: o que vier de GRANT (colunas)
      // depois é o que sobra liberado. '*' fica até um GRANT de tabela inteira.
      if (g.columns.includes('*')) set.add('*');
      else for (const c of g.columns) set.add(c);
    } else if (g.columns.includes('*')) {
      set.clear();
    } else {
      for (const c of g.columns) set.delete(c); // GRANT depois do REVOKE reabre
    }
    closed.set(key, set);
  }
  return [...closed.entries()]
    .filter(([, set]) => set.size > 0)
    .map(([table, set]) => ({ table, columns: [...set].sort() }));
}

/**
 * Colunas liberadas por GRANT explícito para `anon` (a allowlist depois do REVOKE).
 * @returns {Map<string, Set<string>>}
 */
export function anonGrantedColumns(sql) {
  const granted = new Map();
  for (const g of parseColumnGrants(sql)) {
    if (g.role !== 'anon' || g.action !== 'grant' || g.columns.includes('*')) continue;
    const set = granted.get(g.table) ?? new Set();
    for (const c of g.columns) set.add(c);
    granted.set(g.table, set);
  }
  return granted;
}

/** SQL de todas as migrations cujo nome começa com a versão. */
const versionOf = (file) => (file.split('/').pop() ?? '').split('_')[0];

/**
 * @param {{files:string[], read:(p:string)=>string}} input
 *   `files` = caminhos das migrations que a PR toca (relativos à raiz)
 * @returns {Array<{table:string, columns:string[]}>}
 */
export function closedAnonColumnsFromMigrations({ files, read }) {
  const byVersion = new Map();
  for (const f of files) {
    if (!/supabase\/migrations\/[^/]+\.sql$/.test(f)) continue;
    const v = versionOf(f);
    byVersion.set(v, [...(byVersion.get(v) ?? []), f]);
  }
  const merged = new Map();
  for (const group of byVersion.values()) {
    const sql = group.map((f) => read(f)).join('\n');
    for (const { table, columns } of closedAnonColumns(sql)) {
      const set = merged.get(table) ?? new Set();
      for (const c of columns) set.add(c);
      merged.set(table, set);
    }
  }
  return [...merged.entries()]
    .map(([table, set]) => ({ table, columns: [...set].sort() }))
    .sort((a, b) => a.table.localeCompare(b.table));
}

/**
 * Mesma leitura, mas com allowlist resolvida: onde houve `REVOKE SELECT ON TABLE`
 * sem GRANT de tabela inteira depois, as colunas fechadas são todas menos as
 * que o lote concedeu por coluna. Tabela com `*` e sem allowlist fica de fora —
 * fechar a tabela inteira não é o caso deste fluxo.
 * @param {{files:string[], read:(p:string)=>string}} input
 * @returns {Array<{table:string, columns:string[]}>}
 */
export function closedAnonAllowlistFromMigrations({ files, read }) {
  const sql = files
    .filter((f) => /supabase\/migrations\/[^/]+\.sql$/.test(f))
    .map((f) => read(f))
    .join('\n');
  const granted = anonGrantedColumns(sql);
  return closedAnonColumnsFromMigrations({ files, read }).flatMap(({ table, columns }) => {
    if (!columns.includes('*')) return [{ table, columns }];
    // `*` significa tabela inteira revogada: fica liberado só o que o GRANT de
    // coluna entregou depois. `*` na lista indica que houve REVOKE de tabela.
    const allowed = granted.get(table);
    if (!allowed || allowed.size === 0) return [];
    return [{ table, columns: [], allowed: [...allowed].sort() }];
  });
}
