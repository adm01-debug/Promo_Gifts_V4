import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migrationPath = resolve(
  process.cwd(),
  'supabase/migrations/20261207150000_valida_personalizacao_kit_servidor.sql',
);
const rollbackPath = resolve(
  process.cwd(),
  'supabase/rollbacks/20261207150000_valida_personalizacao_kit_servidor.sql',
);

describe('Kit Maker quote: personalização recalculada no servidor', () => {
  it('recalcula por fn_get_customization_price com a mesma entrada que a tela usa', async () => {
    const source = await readFile(migrationPath, 'utf8');

    expect(source).toContain('CREATE OR REPLACE FUNCTION public.fn_kit_quote_assert_server_price');
    expect(source).toContain('public.fn_get_customization_price(');
    // Paridade com useCustomizationPriceReactive: largura/altura só quando a técnica usa
    // faixa dimensional, e nada no 6º argumento (p_num_pontos, default 0).
    // A decisão de faixa dimensional é da RPC: fn_get_customization_price lê
    // t.usa_faixa_dimensional e exige largura/altura quando a técnica usa faixa.
    // A migration chama sempre com 5 argumentos (p_num_pontos omitido).
    expect(source).toMatch(
      /_price := public\.fn_get_customization_price\(\s*_technique_id,\s*_pers_qty,\s*_colors,\s*_width,\s*_height\s*\)/,
    );
    expect(source).not.toContain("nullif(_pers->>'positions_count'");
    // Recusa por 23514, o SQLSTATE que useKitBuilderQuote.ts trata.
    expect(source).toContain("USING ERRCODE = '23514'");
    expect(source).toContain('O custo de personalização de');
    expect(source).toContain('SECURITY DEFINER');
    expect(source).toContain("SET search_path TO 'pg_catalog', 'public'");
    expect(source).not.toMatch(/^\s*(BEGIN|COMMIT)\s*;/im);
    expect(source).not.toMatch(/\b(?:DROP|TRUNCATE)\s+(?:TABLE|COLUMN|FUNCTION)\b/i);
  });

  it('rollback restaura o corpo anterior sem a validação de personalização', async () => {
    const rollback = await readFile(rollbackPath, 'utf8');

    expect(rollback).toContain(
      'CREATE OR REPLACE FUNCTION public.fn_kit_quote_assert_server_price',
    );
    expect(rollback).not.toContain('fn_get_customization_price');
  });
});
