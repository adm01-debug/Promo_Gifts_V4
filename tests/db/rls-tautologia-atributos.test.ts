import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * RLS de atributos de catalogo (2026-12-13).
 *
 * As policies de `attribute_definitions` e `attribute_groups` estavam com a subquery lendo a
 * coluna da PROPRIA tabela (`organization_id IN (SELECT attribute_definitions.organization_id
 * FROM profiles ...)`), o que e `X IN (X)`: sempre verdadeiro para quem tem perfil, sem escopo
 * por organizacao. A migration 20261224160000 reescreve as 8 policies com o escopo real.
 *
 * Este arquivo existe para a tautologia nao voltar em silencio: as migrations anteriores
 * (20261130011644 e 20261206111500) foram registradas como aplicadas e o texto antigo voltou.
 */
const MIG_VERSION = '20261224160000';
const MIG = readFileSync(
  path.resolve(
    import.meta.dirname,
    `../../supabase/migrations/${MIG_VERSION}_corrige_tautologia_rls_atributos.sql`,
  ),
  'utf8',
);

describe('RLS de atributos sem tautologia', () => {
  it('nao compara organization_id com a coluna da propria tabela', () => {
    expect(MIG).not.toMatch(
      /\(\s*attribute_(definitions|groups)\.organization_id\s+FROM/i,
    );
  });

  it('reescreve as 8 policies das duas tabelas', () => {
    for (const tabela of ['attribute_definitions', 'attribute_groups']) {
      for (const cmd of ['select', 'insert', 'update', 'delete']) {
        expect(MIG).toContain(`CREATE POLICY ${tabela}_${cmd}_policy`);
      }
    }
  });

  it('usa a organizacao do perfil do usuario logado', () => {
    const usos = [...MIG.matchAll(/SELECT pr\.organization_id FROM public\.profiles pr WHERE pr\.id = \(SELECT auth\.uid\(\)\)/g)];
    expect(usos).toHaveLength(8);
  });

  it('restringe as policies a authenticated', () => {
    const criadas = [...MIG.matchAll(/CREATE POLICY [\s\S]*?;/g)].map((m) => m[0]);
    expect(criadas).toHaveLength(8);
    expect(criadas.every((c) => /TO authenticated/.test(c))).toBe(true);
  });

  it('mantem a exigencia de dono/admin na escrita de UPDATE', () => {
    const updates = [...MIG.matchAll(/CREATE POLICY attribute_(definitions|groups)_update_policy[\s\S]*?;/g)].map((m) => m[0]);
    expect(updates).toHaveLength(2);
    expect(updates.every((c) => /is_org_owner_or_admin\(organization_id\)/.test(c))).toBe(true);
  });

  it('aborta se alguma policy continuar auto-referente', () => {
    expect(MIG).toMatch(/RAISE EXCEPTION 'rls-tautologia/);
  });

  it('tem rollback versionado', () => {
    expect(existsSync(path.resolve(import.meta.dirname, `../../supabase/rollbacks/${MIG_VERSION}_rollback.sql`))).toBe(true);
  });
});