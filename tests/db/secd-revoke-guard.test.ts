import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * P1 linha 72 da auditoria de 2026-11-28: revisar funcoes/views SECURITY
 * DEFINER executaveis por `authenticated`.
 *
 * Os quatro gates que ja existiam cobrem search_path, hardening de migration
 * nova, drift de `anon` e auditoria live de proconfig — nenhum olhava para
 * `authenticated`. A migration de 13/12 revoga EXECUTE de PUBLIC/anon/
 * authenticated em 192 nomes (193 funcoes, uma com duas assinaturas) de
 * rotinas internas sem chamador e re-concede a `service_role`.
 *
 * Este guarda impede que a migration vire decorativa: se alguem remover o
 * REVOKE, esquecer o GRANT para service_role (quebraria edges/cron), apagar o
 * registro de auditoria ou sumir com o rollback, o teste quebra aqui.
 */
const RAIZ = path.resolve(import.meta.dirname, '../..');
const MIGRATION = readFileSync(
  path.join(
    RAIZ,
    'supabase/migrations/20261213160000_revoga_execute_secd_internal_authenticated.sql',
  ),
  'utf8',
);
const ROLLBACK_PATH = path.join(
  RAIZ,
  'supabase/rollbacks/20261213160000_rollback.sql',
);

const nomes = [...MIGRATION.matchAll(/^\s+'([a-z0-9_]+)',$/gm)].map((m) => m[1]);

describe('revoke de EXECUTE das rotinas SECDEF internas', () => {
  it('cobre um lote real de funcoes, sem duplicatas', () => {
    expect(nomes.length).toBeGreaterThanOrEqual(150);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it('revoga de PUBLIC, anon e authenticated', () => {
    expect(MIGRATION).toContain(
      'REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',
    );
  });

  it('re-concede a service_role para edges e cron nao quebrarem', () => {
    expect(MIGRATION).toContain('GRANT EXECUTE ON FUNCTION %s TO service_role');
  });

  it('registra cada nome revogado para auditoria e rollback', () => {
    expect(MIGRATION).toContain('CREATE TABLE IF NOT EXISTS public.secd_execute_revoked');
    expect(MIGRATION).toContain('INSERT INTO public.secd_execute_revoked');
    expect(MIGRATION).toContain('ENABLE ROW LEVEL SECURITY');
    expect(MIGRATION).toContain('REVOKE ALL ON public.secd_execute_revoked FROM anon, authenticated');
  });

  it('falha se sobrar funcao executavel por authenticated', () => {
    expect(MIGRATION).toContain("has_function_privilege('authenticated', p.oid, 'EXECUTE')");
    expect(MIGRATION).toMatch(/RAISE EXCEPTION 'secd revoke: % funcao\(oes\) ainda executavel/);
  });

  it('tem rollback que devolve EXECUTE a PUBLIC e apaga o registro', () => {
    expect(existsSync(ROLLBACK_PATH)).toBe(true);
    const rollback = readFileSync(ROLLBACK_PATH, 'utf8');
    expect(rollback).toContain("GRANT EXECUTE ON FUNCTION %s TO PUBLIC");
    expect(rollback).toContain('DROP TABLE IF EXISTS public.secd_execute_revoked');
  });
});
