-- Rollback de 20261223190000_kit_colaborador_ve_e_edita.sql

DROP POLICY IF EXISTS ck_select_own_coord_or_collab ON public.custom_kits;
CREATE POLICY ck_select_own_or_coord ON public.custom_kits
  FOR SELECT
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_coord_or_above((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS ck_update_own_coord_or_editor ON public.custom_kits;
CREATE POLICY ck_update_own_or_coord ON public.custom_kits
  FOR UPDATE
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_coord_or_above((SELECT auth.uid()))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.is_coord_or_above((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS kit_variants_select_owner_collab_or_admin ON public.kit_variants;
CREATE POLICY "Owner can view variants" ON public.kit_variants
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
    OR public.is_admin((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS kit_variants_insert_owner_or_editor ON public.kit_variants;
CREATE POLICY "Owner can insert variants" ON public.kit_variants
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS kit_variants_update_owner_or_editor ON public.kit_variants;
CREATE POLICY "Owner can update variants" ON public.kit_variants
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.custom_kits k
      WHERE k.id = kit_variants.kit_master_id AND k.user_id = (SELECT auth.uid())
    )
  );

DROP FUNCTION IF EXISTS public.is_kit_editor(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_kit_viewer(uuid, uuid);