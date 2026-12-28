/**
 * Número do orçamento com vários vendedores ao mesmo tempo. Lê a definição em
 * vigor de `generate_quote_number` no SQL versionado (baseline mais recente e
 * migrations posteriores): sem o lock por ano, inserts concorrentes repetem número.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function currentDefinition(): string {
  const baselineDir = join(process.cwd(), 'supabase/baseline');
  const baseline = readdirSync(baselineDir)
    .filter((file) => file.endsWith('_baseline_schema.sql'))
    .sort()
    .at(-1);
  if (!baseline) throw new Error('baseline de schema não encontrado');
  const version = baseline.split('_')[0] ?? '';
  const migrationsDir = join(process.cwd(), 'supabase/migrations');
  const files = [
    join(baselineDir, baseline),
    ...readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql') && (file.split('_')[0] ?? '') > version)
      .sort()
      .map((file) => join(migrationsDir, file)),
  ];
  const definition =
    /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:"?public"?\.)?"?generate_quote_number"?\s*\(\)[\s\S]*?AS\s+(\$\w*\$)[\s\S]*?\1[^;]*;/gi;
  const found = files.flatMap((file) => readFileSync(file, 'utf8').match(definition) ?? []);
  const last = found.at(-1);
  if (!last) throw new Error('generate_quote_number não encontrada no SQL versionado');
  return last.replace(/--[^\n]*/g, '');
}

describe('generate_quote_number em vigor', () => {
  const sql = currentDefinition();

  it('trava por ano antes de ler o maior número', () => {
    const lock = sql.indexOf('pg_advisory_xact_lock(');
    const read = sql.search(/\bMAX\s*\(/);
    expect(lock).toBeGreaterThan(-1);
    expect(read).toBeGreaterThan(lock);
    expect(sql).toMatch(/hashtext\('quote_number:'\s*\|\|\s*year_short\)/);
  });

  it('mantém o número já informado e ignora prefixo que estouraria o inteiro', () => {
    expect(sql).toMatch(/IF NEW\.quote_number IS NOT NULL AND NEW\.quote_number <> ''/);
    expect(sql).toContain("'^\\d{1,9}$'");
  });
});
