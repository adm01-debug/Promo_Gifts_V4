import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migrationPath = resolve(
  process.cwd(),
  'supabase/migrations/20261210003000_quote_items_assert_moq.sql',
);
const rollbackPath = resolve(process.cwd(), 'supabase/rollbacks/20261210003000_rollback.sql');

describe('quote_items: trigger de quantidade mínima de venda (MOQ) fora do caminho de kit', () => {
  it('cria a função e o trigger pulando linhas de kit e sem produto', async () => {
    const source = await readFile(migrationPath, 'utf8');

    expect(source.split('\n').slice(0, 40).join('\n')).toMatch(
      /-- Rollback: supabase\/rollbacks\/20261210003000_rollback\.sql/,
    );

    // Mesma fonte de verdade que create_kit_quote_transactional já usa para o
    // caminho de kit — nunca products.min_quantity direto, para as duas
    // validações nunca divergirem.
    expect(source).toContain('FROM public.vw_products_min_quantity v');
    expect(source).toContain('effective_min_quantity');

    // Componente de kit (quantity = por kit, não a linha total) é pulado —
    // já validado em outro lugar na granularidade certa.
    expect(source).toContain('IF NEW.kit_group_id IS NOT NULL THEN');
    expect(source).toContain('RETURN NEW;');

    // Item manual/sem produto de catálogo é pulado.
    expect(source).toContain('IF NEW.product_id IS NULL THEN');

    // INSERT-only — não trava edição de orçamento antigo (ver comentário no
    // próprio arquivo sobre a ausência de contagem prévia contra banco vivo).
    expect(source).toContain('BEFORE INSERT ON public.quote_items');
    expect(source).not.toMatch(/BEFORE\s+INSERT\s+OR\s+UPDATE\s+ON\s+public\.quote_items/i);

    // Least privilege: sem SECURITY DEFINER no código executável
    // (authenticated já tem SELECT em vw_products_min_quantity/products/categories).
    // Comentários do cabeçalho mencionam "SECURITY DEFINER" ao explicar a
    // ausência — por isso a checagem é sobre o SQL sem comentários, não o arquivo cru.
    const executable = source.replace(/--[^\n]*/g, '');
    expect(executable).not.toMatch(/SECURITY\s+DEFINER/i);
    expect(executable).not.toMatch(/^\s*(BEGIN|COMMIT)\s*;/im);
    expect(executable).not.toMatch(/\bDROP\s+(?:TABLE|COLUMN)\b/i);
  });

  it('rollback remove o trigger e a função sem tocar em dado', async () => {
    const rollback = await readFile(rollbackPath, 'utf8');

    expect(rollback).toContain('DROP TRIGGER IF EXISTS trg_quote_items_assert_moq');
    expect(rollback).toContain('DROP FUNCTION IF EXISTS public.fn_quote_items_assert_moq');
    expect(rollback).not.toMatch(/\bDELETE\b|\bTRUNCATE\b/i);
  });
});
