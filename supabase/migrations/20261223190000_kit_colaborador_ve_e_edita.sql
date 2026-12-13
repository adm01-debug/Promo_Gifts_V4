-- Colaborador convidado nao conseguia nem abrir o kit.
--
-- Medido em producao (13/12/2026) com dois vendedores reais: kit do vendedor A,
-- colaborador B com permission='edit' em kit_collaborators. Sessao de B:
--   SELECT em custom_kits ......... 0 linhas
--   UPDATE em custom_kits ......... 0 linhas
--   DELETE em custom_kits ......... 0 linhas
--   SELECT em kit_collaborators ... 1 linha (policy "View collaborators if owner or self")
-- Ou seja, B via a lista de colaboradores, podia comentar (kit_comments aceita
-- is_kit_collaborator) mas nao abria o kit: o convite nao entregava nada.
--
-- Causa: a RLS de custom_kits so conhece dono e coordenador+
-- (ck_select_own_or_coord / ck_update_own_or_coord) e as policies de kit_variants
-- so conhecem o dono do kit. is_kit_collaborator existia mas era usada apenas em
-- kit_comments, entao a colaboracao funcionava pela metade.
--
-- Correcao: o colaborador passa a ler o kit e, quando permission='edit', a gravar.
-- DELETE do kit continua restrito ao dono/coordenador (ck_delete_own_or_coord) -
-- colaborador nao apaga o kit alheio. As duas funcoes sao SECURITY DEFINER para
-- nao reentrar na RLS de custom_kits (que agora consulta kit_collaborators, e
-- kit_collaborators consulta custom_kits via is_kit_owner: recursao infinita de policy).
--
-- Rollback: supabase/rollbacks/20261223190000_rollback.sql

CREATE OR REPLACE FUNCTION public.is_kit_viewer(_kit_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.kit_collaborators
    WHERE kit_id = _kit_id AND user_id = _user_id
  );
$function$;

COMMENT ON FUNCTION public.is_kit_viewer(uuid, uuid) IS
  'Colaborador convidado do kit, em qualquer permissao (view ou edit). SECURITY DEFINER para nao reentrar na RLS de custom_kits.';

CREATE OR REPLACE FUNCTION public.is_kit_editor(_kit_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.kit_collaborators
    WHERE kit_id = _kit_id AND user_id = _user_id AND permission = 'edit'
  );
$function$;

COMMENT ON FUNCTION public.is_kit_editor(uuid, uuid) IS
  'Colaborador do kit com permission = edit. SECURITY DEFINER para nao reentrar na RLS de custom_kits.';

DROP POLICY IF EXISTS ck_select_own_or_coord ON public.custom_kits;
CREATE POLICY ck_select_own_coord_or_collab ON public.custom_kits
  FOR SELECT
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_coord_or_above((SELECT auth.uid()))
    OR public.is_kit_viewer(id, (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS ck_update_own_or_coord ON public.custom_kits;
CREATE POLICY ck_update_own_coord_or_editor ON public.custom_kits
  FOR UPDATE
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_coord_or_above((SELECT auth.uid()))
    OR public.is_kit_editor(id, (SELECT auth.uid()))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.is_coord_or_above((SELECT auth.uid()))
    OR public.is_kit_editor(id, (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Owner can view variants" ON public.kit_variants;
CREATE POLICY kit_variants_select_owner_collab_or_admin ON public.kit_variants
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
    OR public.is_admin((SELECT auth.uid()))
    OR public.is_kit_viewer(kit_master_id, (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Owner can insert variants" ON public.kit_variants;
CREATE POLICY kit_variants_insert_owner_or_editor ON public.kit_variants
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
    OR public.is_kit_editor(kit_master_id, (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Owner can update variants" ON public.kit_variants;
CREATE POLICY kit_variants_update_owner_or_editor ON public.kit_variants
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
    OR public.is_kit_editor(kit_master_id, (SELECT auth.uid()))
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
    OR public.is_kit_editor(kit_master_id, (SELECT auth.uid()))
  );