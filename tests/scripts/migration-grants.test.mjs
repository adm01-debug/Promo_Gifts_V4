/**
 * Regra de PR do `public-views-drift` (E118i): coluna que a migration da
 * própria PR fecha para o visitante é aceita no PR, desde que a CI prove o
 * fechamento no banco descartável. Na main/de fora de PR nada é aceito.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  closedAnonColumns,
  closedAnonColumnsFromMigrations,
  parseColumnGrants,
  stripSqlComments,
} from '../../scripts/lib/migration-grants.mjs';
import { diffAnonTables } from '../../scripts/check-public-views-drift.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const doc = {
  tables: [
    {
      table: 'product_novelties',
      exposure: 'catalogo-publico-por-coluna',
      reason: 'x',
      columns: ['id', 'product_id', 'detected_at'],
    },
  ],
};

const liveAberto = [
  {
    relname: 'product_novelties',
    relkind: 'r',
    anon_select: false,
    anon_columns: ['id', 'product_id', 'detected_at', 'supplier_id', 'notes'],
    columns: ['id', 'product_id', 'detected_at', 'supplier_id', 'notes'],
  },
];

const migrationFecha = `
  REVOKE SELECT (supplier_id, notes)
    ON TABLE public.product_novelties FROM anon, authenticated;
`;

describe('leitura dos GRANT de coluna da migration', () => {
  it('lê a coluna revogada e ignora o comentário', () => {
    expect(closedAnonColumns(`-- REVOKE SELECT (ignorada) ON public.x FROM anon;\n${migrationFecha}`)).toEqual([
      { table: 'product_novelties', columns: ['notes', 'supplier_id'] },
    ]);
  });

  it('REVOKE de tabela inteira não conta como coluna fechada', () => {
    expect(closedAnonColumns('REVOKE SELECT ON TABLE public.product_variants FROM anon;')).toEqual([]);
  });

  it('GRANT depois do REVOKE reabre a coluna', () => {
    expect(
      closedAnonColumns('REVOKE SELECT (a, b) ON public.t FROM anon;\nGRANT SELECT (a) ON public.t TO anon;'),
    ).toEqual([{ table: 't', columns: ['b'] }]);
  });

  it('só o papel do visitante fecha; revogar de authenticated não conta', () => {
    const [grant] = parseColumnGrants('REVOKE SELECT (a) ON public.t FROM authenticated;');
    expect(grant).toMatchObject({ action: 'revoke', role: 'authenticated', columns: ['a'] });
    expect(closedAnonColumns('REVOKE SELECT (a) ON public.t FROM authenticated;')).toEqual([]);
  });

  it('stripSqlComments preserva o SQL entre aspas', () => {
    expect(stripSqlComments("select 'a--b'; -- fim")).toBe("select 'a--b'; ");
  });

  it('a migration real da PR fecha as colunas que o relato de produção lista', () => {
    const closed = closedAnonColumnsFromMigrations({
      files: ['supabase/migrations/20270102151000_sem_link_publico_e_leitura_do_catalogo.sql'],
      read: (p) => readFileSync(path.join(ROOT, p), 'utf8'),
    });
    // a migration libera a vitrine por coluna; ela não revoga coluna nenhuma
    expect(closed).toEqual([]);
  });
});

describe('diffAnonTables com a regra de PR', () => {
  it('sem a lista de fechamento (main) a coluna nova legível por anon reprova', () => {
    const errors = diffAnonTables(doc, liveAberto);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('supplier_id');
  });

  it('no PR, coluna nova que a migration fecha é aceita', () => {
    expect(
      diffAnonTables(doc, liveAberto, closedAnonColumns(migrationFecha)),
    ).toEqual([]);
  });

  it('no PR, coluna nova que a migration NÃO fecha continua reprovando', () => {
    const errors = diffAnonTables(doc, liveAberto, [{ table: 'product_novelties', columns: ['supplier_id'] }]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('notes');
    expect(errors[0]).not.toContain('supplier_id');
  });

  it('coluna do contrato some do banco continua reprovando', () => {
    const errors = diffAnonTables(doc, [{ relname: 'product_novelties', relkind: 'r', anon_select: false, anon_columns: ['id'] }], [
      { table: 'product_novelties', columns: ['product_id', 'detected_at'] },
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('ausentes no banco');
  });
});
