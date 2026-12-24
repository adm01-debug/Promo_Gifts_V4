/**
 * QA Etapa 019 (ACH-013) — Prova da tautologia nas policies RLS
 *
 * Bug: migration 20261022100010_perf_rls_auth_uid_wrapper.sql usa
 *   organization_id IN (SELECT <tabela>.organization_id FROM profiles ...)
 * onde a subquery seleciona a coluna da tabela EXTERNA → X IN (X) → sempre true.
 *
 * Esta suíte tem DUAS camadas:
 *
 * 1. Estática (sem credenciais) — varre TODAS as migrations em ordem de versão,
 *    toma a ÚLTIMA definição de cada policy das tabelas vigiadas e afirma que
 *    nenhuma delas contém o padrão tautológico. Lia só o arquivo da 20261022100010,
 *    que é migration já aplicada e por isso nunca pode ser editada: o texto
 *    tautológico segue nele para sempre e o teste era insatisfazível por
 *    construção, mesmo depois de as etapas 020-025 reescreverem as policies
 *    (20261129000600, 20261206111500, 20261208170000).
 *
 * 2. Runtime (com credenciais) — consulta pg_policies e afirma que o `qual`
 *    de cada policy NÃO contém a referência correlacionada.
 *    Skipped em CI sem env vars.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

// ─── Configuração ────────────────────────────────────────────────────────────

const MIGRATIONS_DIR = path.resolve('supabase/migrations');

/** Migration que introduziu a tautologia (ACH-013). Referência histórica. */
const WRAPPER_MIGRATION = path.join(
  MIGRATIONS_DIR,
  '20261022100010_perf_rls_auth_uid_wrapper.sql'
);

type PolicyDefinition = { policy: string; file: string; body: string };

/**
 * Última definição de cada policy da tabela, varrendo as migrations em ordem de
 * versão. É esse estado que chega a produção: a migration tautológica continua
 * no histórico, mas vale quem redefiniu a policy depois dela.
 */
function lastPolicyDefinitions(table: string): PolicyDefinition[] {
  const byPolicy = new Map<string, PolicyDefinition>();
  const header = new RegExp(
    `(?:CREATE|ALTER)\\s+POLICY\\s+(?:IF NOT EXISTS\\s+)?\"?([A-Za-z0-9_]+)\"?\\s+ON\\s+(?:public\\.)?\"?${table}\"?\\b`,
    'gi'
  );
  for (const file of readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    header.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = header.exec(sql)) !== null) {
      const end = sql.indexOf(';', match.index);
      const body = sql.slice(match.index, end === -1 ? undefined : end);
      byPolicy.set(match[1], { policy: match[1], file, body });
    }
  }
  return [...byPolicy.values()];
}

/** As 6 tabelas com policies tautológicas (ACH-013). */
const TAUTOLOGICAL_TABLES = [
  'attribute_definitions',
  'attribute_groups',
  'material_types',
  'material_variations',
  'supplier_attribute_definitions',
  'supplier_materials',
] as const;

/** Pattern que indica tautologia: outer-table.organization_id dentro de FROM profiles. */
function tautologyPattern(table: string): RegExp {
  return new RegExp(`SELECT\\s+${table}\\.organization_id\\s+FROM\\s+profiles`, 'i');
}

const hasCredentials =
  !!process.env.VITE_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

// ─── Camada 1: análise estática da migration ─────────────────────────────────

describe('ACH-013: tautologia RLS — análise estática da última definição de cada policy', () => {
  for (const table of TAUTOLOGICAL_TABLES) {
    it(`${table}: nenhuma policy vigente usa SELECT ${table}.organization_id FROM profiles`, () => {
      const definitions = lastPolicyDefinitions(table);
      expect(
        definitions.length,
        `nenhuma policy encontrada para ${table} em ${MIGRATIONS_DIR} — o varredor quebrou`
      ).toBeGreaterThan(0);

      const pattern = tautologyPattern(table);
      const tautological = definitions
        .filter((definition) => pattern.test(definition.body))
        .map((definition) => `${definition.policy} (${definition.file})`);

      expect(
        tautological,
        `TAUTOLOGIA VIGENTE em ${table}: a última definição da policy ainda usa ` +
          `"SELECT ${table}.organization_id FROM profiles", o que a torna sempre verdadeira (X IN (X)). ` +
          `A tautologia nasceu em ${path.basename(WRAPPER_MIGRATION)}; corrija com uma migration NOVA ` +
          `que redefina a policy com user_organizations ou profiles.organization_id.`
      ).toEqual([]);
    });
  }
});

// ─── Camada 2: verificação runtime em pg_policies ────────────────────────────

describe.skipIf(!hasCredentials)(
  'ACH-013: tautologia RLS — verificação runtime em pg_policies',
  () => {
    const supabase = hasCredentials
      ? createClient(process.env.VITE_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
      : null;

    for (const table of TAUTOLOGICAL_TABLES) {
      it(`${table}: pg_policies.qual não deve conter referência correlacionada`, async () => {
        const { data, error } = await supabase!
          .from('pg_policies')
          .select('policyname, qual, with_check')
          .eq('schemaname', 'public')
          .eq('tablename', table);

        expect(error, `Erro ao consultar pg_policies para ${table}`).toBeNull();

        for (const row of data ?? []) {
          const haystack = `${row.qual ?? ''} ${row.with_check ?? ''}`;
          const pattern = tautologyPattern(table);
          expect(
            pattern.test(haystack),
            `TAUTOLOGIA EM PRODUÇÃO: policy "${row.policyname}" em ${table} usa ` +
              `"SELECT ${table}.organization_id FROM profiles" → sempre verdadeiro`
          ).toBe(false);
        }
      });
    }
  }
);
