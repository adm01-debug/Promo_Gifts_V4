import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * `public.mv_product_compositions` e um wrapper SECURITY DEFINER sobre
 * `analytics.mv_product_compositions` e estava com SELECT liberado para `anon`.
 *
 * Medido em producao em 2026-12-13: sessao `anon` (apenas a anon key, que vai no bundle
 * publico) devolvia 8537 linhas com `organization_id`, `product_name` e `materials_detail`
 * de todos os tenants. Nenhuma rota publica consome essa view - a versao usada pelo
 * catalogo e `v_product_compositions_public`, que nao expoe `organization_id`.
 *
 * Este arquivo guarda a correcao e impede que uma migration futura devolva o grant.
 */

const RAIZ = path.resolve(import.meta.dirname, '../..');
const VERSAO = '20261223200000';
const DIR_MIG = path.join(RAIZ, 'supabase/migrations');
const ARQ = path.join(DIR_MIG, `${VERSAO}_revoke_anon_composicoes_produto.sql`);
const ARQ_RB = path.join(RAIZ, `supabase/rollbacks/${VERSAO}_rollback.sql`);

const semComentario = (s: string) =>
  s
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n')
    .replace(/\s+/g, ' ')
    .toUpperCase();

const sql = semComentario(readFileSync(ARQ, 'utf8'));
const rb = semComentario(readFileSync(ARQ_RB, 'utf8'));

describe('anon nao le composicoes de produto (20261223200000)', () => {
  it('revoga SELECT de anon na view de composicoes', () => {
    expect(sql).toContain('REVOKE SELECT ON PUBLIC.MV_PRODUCT_COMPOSITIONS FROM ANON');
  });

  it('reafirma o acesso de authenticated e service_role', () => {
    expect(sql).toContain('GRANT SELECT ON PUBLIC.MV_PRODUCT_COMPOSITIONS TO AUTHENTICATED');
    expect(sql).toContain('GRANT SELECT ON PUBLIC.MV_PRODUCT_COMPOSITIONS TO SERVICE_ROLE');
  });

  it('nao converte o wrapper de analytics para security_invoker', () => {
    // O incidente de 2026-07-17 (403 em massa no PostgREST) veio de converter os wrappers
    // de `analytics` para security_invoker = true. O controle aqui e o GRANT.
    expect(sql).not.toContain('SECURITY_INVOKER');
  });

  it('rollback devolve o grant a anon', () => {
    expect(rb).toContain('GRANT SELECT ON PUBLIC.MV_PRODUCT_COMPOSITIONS TO ANON');
  });

  it('nenhuma migration posterior devolve o grant a anon ou a PUBLIC', () => {
    const posteriores = readdirSync(DIR_MIG)
      .filter((f) => f.endsWith('.sql') && f > `${VERSAO}_` && f !== `${VERSAO}_revoke_anon_composicoes_produto.sql`)
      .filter((f) => {
        const corpo = semComentario(readFileSync(path.join(DIR_MIG, f), 'utf8'));
        return (
          corpo.includes('MV_PRODUCT_COMPOSITIONS') &&
          /GRANT\s+[^;]*\b(ANON|PUBLIC)\b/.test(corpo)
        );
      });
    expect(posteriores).toEqual([]);
  });
});