/**
 * RLS das tabelas críticas, lida do SQL versionado: o baseline mais recente de
 * `supabase/baseline/` somado às migrations posteriores. Não consulta o banco
 * (o estado real é conferido por supabase/functions/tests/rls-policies_test.ts).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const TABLES = ['orders', 'organizations', 'profiles', 'quotes', 'user_roles'];

interface Policy {
  table: string;
  name: string;
  command: string;
  toService: boolean;
  body: string;
}

function versionedSql(): string {
  const baselineDir = join(process.cwd(), 'supabase/baseline');
  const baseline = readdirSync(baselineDir)
    .filter((file) => file.endsWith('_baseline_schema.sql'))
    .sort()
    .at(-1);
  if (!baseline) throw new Error('baseline de schema não encontrado');
  const version = baseline.split('_')[0] ?? '';
  const migrationsDir = join(process.cwd(), 'supabase/migrations');
  const later = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql') && (file.split('_')[0] ?? '') > version)
    .sort();
  return [join(baselineDir, baseline), ...later.map((file) => join(migrationsDir, file))]
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n')
    .replace(/--[^\n]*/g, '');
}

const sql = versionedSql();
const tableRef = `(?:"?public"?\\.)?"?(${TABLES.join('|')})"?(?![\\w"])`;

function effectivePolicies(): Policy[] {
  const policies = new Map<string, Policy>();
  const statement = new RegExp(
    `(CREATE|DROP|ALTER)\\s+POLICY\\s+(?:IF\\s+EXISTS\\s+)?"?([^"\\n]+?)"?\\s+ON\\s+${tableRef}([^;]*);`,
    'gi',
  );
  for (const [, verb = '', name = '', table = '', rest = ''] of sql.matchAll(statement)) {
    const key = `${table}.${name}`;
    if (verb.toUpperCase() === 'DROP') {
      policies.delete(key);
      continue;
    }
    if (verb.toUpperCase() === 'ALTER') {
      throw new Error(`ALTER POLICY em ${key}: ensine este teste a aplicá-lo`);
    }
    const head = rest.split(/\b(?:USING|WITH CHECK)\b/i)[0] ?? '';
    policies.set(key, {
      table,
      name,
      command: /\bFOR\s+(\w+)/i.exec(head)?.[1]?.toUpperCase() ?? 'ALL',
      toService: /\bTO\s+"?service_role"?/i.test(head),
      body: rest,
    });
  }
  return [...policies.values()];
}

const policies = effectivePolicies();
const of = (table: string, ...commands: string[]) =>
  policies.filter((p) => p.table === table && commands.includes(p.command));
const writes = policies.filter((p) => p.command !== 'SELECT' && !p.toService);
const unconditional = /\b(?:USING|WITH CHECK)\s*\(\s*true\s*\)/i;

describe('RLS das tabelas críticas', () => {
  it.each(TABLES)('%s: RLS ligada e nunca desligada depois', (table) => {
    const toggles = [
      ...sql.matchAll(
        new RegExp(
          `ALTER TABLE\\s+(?:ONLY\\s+)?(?:"?public"?\\.)?"?${table}"?\\s+(ENABLE|DISABLE) ROW LEVEL SECURITY`,
          'gi',
        ),
      ),
    ].map((match) => match[1]?.toUpperCase());
    expect(toggles.at(-1)).toBe('ENABLE');
  });

  it('nenhuma policy é dirigida ao visitante sem login', () => {
    expect(policies.filter((p) => /\bTO\s+"?anon\b/i.test(p.body))).toEqual([]);
  });

  it('só o service_role tem escrita sem condição', () => {
    expect(writes.length).toBeGreaterThan(0);
    expect(writes.filter((p) => unconditional.test(p.body)).map((p) => p.name)).toEqual([]);
  });

  it('quotes: ler, criar e alterar exigem a organização e o dono ou a coordenação', () => {
    for (const command of ['INSERT', 'SELECT', 'UPDATE']) {
      const found = of('quotes', command, 'ALL');
      expect(found.length, command).toBeGreaterThan(0);
      for (const policy of found) {
        expect(policy.body, policy.name).toContain('user_is_org_member');
        expect(policy.body, policy.name).toContain('seller_id');
      }
    }
  });

  it('quotes e organizations: apagar é do dono ou admin da organização', () => {
    for (const table of ['organizations', 'quotes']) {
      const found = of(table, 'DELETE', 'ALL');
      expect(found.length, table).toBeGreaterThan(0);
      for (const policy of found)
        expect(policy.body, policy.name).toContain('is_org_owner_or_admin');
    }
  });

  it('profiles: cada um cria e altera só o próprio, e ninguém apaga', () => {
    const found = of('profiles', 'INSERT', 'UPDATE');
    expect(found.length).toBeGreaterThan(0);
    for (const policy of found) {
      expect(policy.body, policy.name).toContain('auth"."uid"');
      expect(policy.body, policy.name).toContain('user_id');
    }
    expect(of('profiles', 'DELETE', 'ALL')).toEqual([]);
  });

  it('user_roles: toda escrita exige função de administrador ou dev', () => {
    const found = of('user_roles', 'ALL', 'DELETE', 'INSERT', 'UPDATE');
    expect(found.length).toBeGreaterThan(0);
    expect(found.filter((p) => !/is_(admin|admin_strict|dev)"/.test(p.body))).toEqual([]);
  });

  it('organizations: só o backend cria', () => {
    const found = of('organizations', 'INSERT', 'ALL');
    expect(found.length).toBeGreaterThan(0);
    expect(found.filter((p) => !p.toService)).toEqual([]);
  });
});
