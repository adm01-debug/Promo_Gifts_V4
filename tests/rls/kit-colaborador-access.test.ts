import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Colaborador convidado do kit nao conseguia abrir o kit (KMC-020, anexo A linha 75).
 *
 * Medido em producao em 2026-12-13 com dois vendedores reais: com um colaborador
 * `permission = 'edit'` em `kit_collaborators`, a sessao dele devolvia 0 linhas em
 * `custom_kits` (SELECT, UPDATE e DELETE) e 1 linha em `kit_collaborators`. A RLS de
 * `custom_kits` so conhecia dono e coordenador+, e as policies de `kit_variants` so
 * conheciam o dono do kit: `is_kit_collaborator` existia desde sempre mas era usada
 * apenas em `kit_comments`, entao a colaboracao funcionava pela metade.
 *
 * A migration 20261223190000 liga o colaborador na leitura (qualquer permissao) e na
 * gravacao (somente `permission = 'edit'`), sem abrir DELETE do kit. Este arquivo e a
 * guarda do ganho: se alguem remover o gate de colaborador das policies, o convite
 * volta a nao entregar nada e ninguem percebe.
 */

const RAIZ = path.resolve(import.meta.dirname, '../..');
const VERSAO = '20261223190000';
const ARQ = path.join(RAIZ, `supabase/migrations/${VERSAO}_kit_colaborador_ve_e_edita.sql`);
const ARQ_RB = path.join(RAIZ, `supabase/rollbacks/${VERSAO}_rollback.sql`);

const bruto = readFileSync(ARQ, 'utf8');
const semComentario = (s: string) =>
  s
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n')
    .replace(/\s+/g, ' ');
const sql = semComentario(bruto);
const rb = semComentario(readFileSync(ARQ_RB, 'utf8'));

describe('kit: colaborador ve e edita (20261223190000)', () => {
  it('cria os dois helpers como SECURITY DEFINER com search_path', () => {
    for (const fn of ['is_kit_viewer', 'is_kit_editor']) {
      const m = sql.match(
        new RegExp(
          `CREATE OR REPLACE FUNCTION public\\.${fn}\\(_kit_id uuid, _user_id uuid\\)[\\s\\S]*?\\$function\\$;`,
        ),
      );
      expect(m, `${fn} ausente`).not.toBeNull();
      const corpo = m![0];
      expect(corpo).toContain('SECURITY DEFINER');
      expect(corpo).toContain('SET search_path = public');
      expect(corpo).toContain('public.kit_collaborators');
    }
  });

  it('is_kit_editor exige permission = edit e is_kit_viewer nao filtra permissao', () => {
    const editor = sql.match(/FUNCTION public\.is_kit_editor[\s\S]*?\$function\$;/);
    expect(editor![0]).toContain("permission = 'edit'");
    const viewer = sql.match(/FUNCTION public\.is_kit_viewer[\s\S]*?\$function\$;/);
    expect(viewer![0]).not.toContain('permission');
  });

  it('custom_kits: SELECT e UPDATE passam pelo colaborador, DELETE continua so dono/coord', () => {
    expect(sql).toContain('DROP POLICY IF EXISTS ck_select_own_or_coord ON public.custom_kits');
    expect(sql).toContain('CREATE POLICY ck_select_own_coord_or_collab ON public.custom_kits');
    expect(sql).toMatch(/ck_select_own_coord_or_collab[\s\S]*?public\.is_kit_viewer\(id,/);

    expect(sql).toContain('DROP POLICY IF EXISTS ck_update_own_or_coord ON public.custom_kits');
    expect(sql).toContain('CREATE POLICY ck_update_own_coord_or_editor ON public.custom_kits');
    expect(sql).toMatch(/ck_update_own_coord_or_editor[\s\S]*?public\.is_kit_editor\(id,/);

    expect(sql).not.toContain('ck_delete_own_or_coord');
  });

  it('kit_variants: leitura e escrita por colaborador, DELETE nao e tocado', () => {
    expect(sql).toContain('DROP POLICY IF EXISTS "Owner can view variants" ON public.kit_variants');
    expect(sql).toMatch(/kit_variants_select_owner_collab_or_admin[\s\S]*?is_kit_viewer\(kit_master_id,/);
    expect(sql).toContain('DROP POLICY IF EXISTS "Owner can insert variants" ON public.kit_variants');
    expect(sql).toMatch(/kit_variants_insert_owner_or_editor[\s\S]*?is_kit_editor\(kit_master_id,/);
    expect(sql).toContain('DROP POLICY IF EXISTS "Owner can update variants" ON public.kit_variants');
    expect(sql).toMatch(/kit_variants_update_owner_or_editor[\s\S]*?is_kit_editor\(kit_master_id,/);
    expect(sql).not.toContain('Owner can delete variants');
  });

  it('nao mexe em kit_comments nem nas policies de convite/remocao de colaborador', () => {
    expect(sql).not.toContain('ON public.kit_comments');
    expect(sql).not.toContain('ON public.kit_collaborators');
  });

  it('rollback existe, restaura as policies pelo nome original e remove os helpers', () => {
    expect(existsSync(ARQ_RB)).toBe(true);
    for (const p of ['ck_select_own_or_coord', 'ck_update_own_or_coord']) {
      expect(rb).toContain(`CREATE POLICY ${p} ON public.custom_kits`);
    }
    for (const p of ['Owner can view variants', 'Owner can insert variants', 'Owner can update variants']) {
      expect(rb).toContain(`CREATE POLICY "${p}" ON public.kit_variants`);
    }
    expect(rb).toContain('DROP FUNCTION IF EXISTS public.is_kit_editor(uuid, uuid)');
    expect(rb).toContain('DROP FUNCTION IF EXISTS public.is_kit_viewer(uuid, uuid)');
  });

  it('a migration referencia o proprio rollback', () => {
    expect(bruto).toContain(`supabase/rollbacks/${VERSAO}_rollback.sql`);
  });
});