import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Nove funções foram removidas em produção FORA do fluxo de migration, entre
 * 2026-06 e 2026-12, e a cadeia nunca registrou a remoção: num replay completo
 * (`supabase db reset`, branch de preview, ensaio de restauração) o banco nasce
 * com nove funções que `doufsxqlfjyuvxuezpln` não tem.
 *
 * A migration 20261209210000 espelha essas remoções na cadeia — mesmo
 * movimento, em sentido contrário, das duas que o repositório já tem:
 * 20260513000000_reconcile_orphan_functions_from_prod.sql (produção → cadeia) e
 * 20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql.
 *
 * Este arquivo é a guarda do ganho. Sem ele, qualquer migration futura pode
 * recriar uma das nove sem ninguém perceber — e uma delas, a de novidades, a
 * própria produção documenta em COMMENT como removida por expirar 6016 produtos
 * válidos indevidamente (usava products.created_at em vez de expires_at).
 */

const RAIZ = path.resolve(import.meta.dirname, '../..');
const DIR_MIG = path.join(RAIZ, 'supabase/migrations');
const VERSAO = '20261222160000';
const ARQ_ESPELHO = `${VERSAO}_espelhar_remocoes_de_funcoes_feitas_em_producao.sql`;

/** As nove, e a migration que ainda carrega a definição de cada uma. */
const REMOVIDAS: ReadonlyArray<readonly [string, string]> = [
  ['create_default_print_areas_for_product', '20250103070000_complete_catalog_structure.sql'],
  ['create_quote_version', '20251228000005_quote_versioning.sql'],
  ['fn_apply_asia_properties_to_product', '20260513000000_reconcile_orphan_functions_from_prod.sql'],
  ['fn_expire_product_novelties', '20260513000000_reconcile_orphan_functions_from_prod.sql'],
  ['get_color_filters', '20260109125132_c8eb2ca4-378d-455c-b380-0f1b3b55efd6.sql'],
  ['li_increment_api_usage', '20260513000000_reconcile_orphan_functions_from_prod.sql'],
  ['populate_media_from_products', '20260513000000_reconcile_orphan_functions_from_prod.sql'],
  ['reset_credit_limits', '20250103090000_mockup_ai_complete.sql'],
  ['update_media_timestamp', '20260513000000_reconcile_orphan_functions_from_prod.sql'],
];

const migrations = readdirSync(DIR_MIG).filter((f) => f.endsWith('.sql')).sort();
const espelho = readFileSync(path.join(DIR_MIG, ARQ_ESPELHO), 'utf8');

const criaFuncao = (sql: string, nome: string) =>
  new RegExp(`create\\s+(or\\s+replace\\s+)?function\\s+("?public"?\\.)?"?${nome}"?\\s*\\(`, 'i').test(sql);

describe('espelho das funções removidas em produção (20261222160000)', () => {
  it('a migration existe e declara rollback lógico no cabeçalho (Gate 1.3)', () => {
    expect(espelho).toMatch(
      new RegExp(`^--\\s*Rollback:\\s*supabase/rollbacks/${VERSAO}_rollback\\.sql\\s*$`, 'm'),
    );
    expect(existsSync(path.join(RAIZ, 'supabase/rollbacks', `${VERSAO}_rollback.sql`))).toBe(true);
  });

  it('não usa CASCADE nem transação de topo (conflitariam com psql -1)', () => {
    // Só o SQL executável: o cabeçalho explica, em prosa, por que não há CASCADE.
    const executavel = espelho
      .split('\n')
      .filter((l) => !l.trimStart().startsWith('--'))
      .join('\n');
    expect(executavel).not.toMatch(/\bcascade\b/i);
    expect(executavel).not.toMatch(/^\s*(begin|commit|rollback)\s*;/im);
  });

  it('cita as nove funções, uma a uma', () => {
    for (const [nome] of REMOVIDAS) expect(espelho).toContain(`'${nome}'`);
  });

  it('nenhuma migration posterior recria qualquer uma das nove', () => {
    const posteriores = migrations.filter((f) => f.slice(0, 14) > VERSAO);
    const reincidentes: string[] = [];
    for (const arq of posteriores) {
      const sql = readFileSync(path.join(DIR_MIG, arq), 'utf8');
      for (const [nome] of REMOVIDAS) {
        if (criaFuncao(sql, nome)) reincidentes.push(`${arq} recria ${nome}`);
      }
    }
    expect(reincidentes).toEqual([]);
  });

  it('a definição de cada uma continua recuperável, e o rollback diz onde', () => {
    const rollback = readFileSync(path.join(RAIZ, 'supabase/rollbacks', `${VERSAO}_rollback.sql`), 'utf8');
    for (const [nome, origem] of REMOVIDAS) {
      expect(existsSync(path.join(DIR_MIG, origem)), `${origem} deveria existir`).toBe(true);
      expect(criaFuncao(readFileSync(path.join(DIR_MIG, origem), 'utf8'), nome)).toBe(true);
      expect(rollback).toContain(origem);
      expect(rollback).toContain(nome);
    }
  });

  it('o rollback proíbe explicitamente recriar a função de novidades', () => {
    const rollback = readFileSync(path.join(RAIZ, 'supabase/rollbacks', `${VERSAO}_rollback.sql`), 'utf8');
    expect(rollback).toMatch(/N[ÃA]O RECRIE fn_expire_product_novelties/);
    expect(rollback).toContain('6016');
  });
});
