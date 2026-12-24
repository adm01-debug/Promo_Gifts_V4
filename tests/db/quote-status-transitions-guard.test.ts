import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { QUOTE_VALID_TRANSITIONS, type QuoteStatus } from '@/lib/quote-status-config';

/**
 * P0 #60 da auditoria de 2026-11-28.
 *
 * `QUOTE_VALID_TRANSITIONS` (src/lib/quote-status-config.ts) sempre existiu como
 * intenção, mas nada no banco a cobrava: o CHECK `valid_quote_status` só garante
 * que o valor pertence ao enum, então qualquer UPDATE aceitava pares proibidos
 * (`cancelled` -> `approved`, `converted` -> `draft`, ...). Ressuscitar orçamento
 * cancelado ou reabrir histórico convertido dependia só de quem escrevia.
 *
 * A migration `20261203190000_quotes_status_transitions_guard.sql` cria o
 * trigger que fecha isso. Este arquivo existe para o par TypeScript/SQL não
 * divergir: a matriz está escrita nos dois lugares (o app precisa dela para
 * desabilitar botão, o banco para garantir), e uma mudança em um só lado passa
 * silenciosa em revisão.
 */
const MIG = readFileSync(
  path.resolve(
    import.meta.dirname,
    '../../supabase/migrations/20261203190000_quotes_status_transitions_guard.sql',
  ),
  'utf8',
);

/**
 * Extrai `WHEN '<status>' THEN ARRAY['a', 'b', ...]` da função PL/pgSQL.
 * `ARRAY[]::text[]` (terminal) vira lista vazia.
 */
function matrizDoBanco(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const re = /WHEN\s+'([a-z_]+)'\s+THEN\s+ARRAY\[([^\]]*)\]/g;
  for (const m of MIG.matchAll(re)) {
    out[m[1]] = [...m[2].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  }
  return out;
}

describe('matriz de transições de status de orçamento (P0 #60)', () => {
  it('o banco conhece exatamente os mesmos status do TypeScript', () => {
    const doBanco = matrizDoBanco();
    const doTs = Object.keys(QUOTE_VALID_TRANSITIONS);
    expect(Object.keys(doBanco).sort()).toEqual(doTs.sort());
  });

  it.each(Object.keys(QUOTE_VALID_TRANSITIONS))(
    'transições permitidas a partir de %s são idênticas nos dois lados',
    (from) => {
      const doBanco = matrizDoBanco()[from] ?? [];
      const doTs = QUOTE_VALID_TRANSITIONS[from as QuoteStatus] ?? [];
      expect([...doBanco].sort()).toEqual([...doTs].sort());
    },
  );

  it('status terminal não tem saída em nenhum dos lados', () => {
    for (const terminal of ['converted', 'cancelled'] as const) {
      expect(QUOTE_VALID_TRANSITIONS[terminal]).toHaveLength(0);
      expect(matrizDoBanco()[terminal]).toHaveLength(0);
    }
  });

  it('o trigger é BEFORE UPDATE OF status e cobre o total de pares proibidos', () => {
    expect(MIG).toMatch(/CREATE TRIGGER trg_quotes_assert_status_transition/);
    expect(MIG).toMatch(/BEFORE UPDATE OF status ON public\.quotes/);
    expect(MIG).toMatch(/WHEN \(OLD\.status IS DISTINCT FROM NEW\.status\)/);
    // 10 status x 10 pares possíveis = 100; 32 são válidos (31 da matriz +
    // o no-op de manter o mesmo status), logo 68 proibidos pelo trigger.
    const permitidos = Object.values(matrizDoBanco()).reduce((n, l) => n + l.length, 0);
    expect(permitidos).toBe(31);
  });

  it('declara o cabeçalho -- Rollback: exigido pelo preflight de aplicação', () => {
    const cabecalho = MIG.split('\n').slice(0, 40).join('\n');
    expect(cabecalho).toMatch(/^-- Rollback: supabase\/rollbacks\/20261203190000_rollback\.sql$/m);
  });
});