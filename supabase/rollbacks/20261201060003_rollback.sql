-- Rollback de 20261201060003_magazine_rpc_only_contract
-- Restaura grants e policies de produção de 2026-12-01 (copiados de
-- pg_class.relacl, pg_proc.proacl e pg_policies). NAO usar em condições
-- normais: reabre escrita direta em magazines/magazine_items fora do CAS
-- (membro da org volta a poder apagar itens de rascunho alheio) e as RPCs
-- legadas *_atomic sem edit_version.

-- RPCs legadas: EXECUTE para authenticated e service_role (PUBLIC/anon não tinham).
GRANT EXECUTE ON FUNCTION public.magazine_add_items_atomic(UUID,TIMESTAMPTZ,JSONB) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.magazine_remove_items_atomic(UUID,TIMESTAMPTZ,UUID[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.magazine_reorder_items_atomic(UUID,TIMESTAMPTZ,UUID[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.magazine_duplicate_atomic(UUID,TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.magazine_update_metadata_atomic(UUID,TIMESTAMPTZ,JSONB) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.magazine_publish_atomic(UUID) TO authenticated, service_role;

-- Tabelas: authenticated=arwdxtm (sem TRUNCATE), service_role=arwdDxtm.
-- SELECT/REFERENCES/TRIGGER/MAINTAIN não foram revogados pela migration.
GRANT INSERT, UPDATE, DELETE ON TABLE public.magazines, public.magazine_items TO authenticated;
GRANT INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.magazines, public.magazine_items TO service_role;

-- Policies de escrita de magazines (magazines_select não foi alterada).
DROP POLICY IF EXISTS magazines_insert ON public.magazines;
CREATE POLICY magazines_insert ON public.magazines
  AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (public.has_role(( SELECT ( SELECT auth.uid() AS uid) AS uid), 'admin'::public.app_role) OR (owner_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)));

DROP POLICY IF EXISTS magazines_update ON public.magazines;
CREATE POLICY magazines_update ON public.magazines
  AS PERMISSIVE FOR UPDATE TO authenticated
  USING (public.has_role(( SELECT ( SELECT auth.uid() AS uid) AS uid), 'admin'::public.app_role) OR ((owner_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) AND (deleted_at IS NULL)))
  WITH CHECK (public.has_role(( SELECT ( SELECT auth.uid() AS uid) AS uid), 'admin'::public.app_role) OR (owner_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)));

DROP POLICY IF EXISTS magazines_delete ON public.magazines;
CREATE POLICY magazines_delete ON public.magazines
  AS PERMISSIVE FOR DELETE TO authenticated
  USING (public.has_role(( SELECT ( SELECT auth.uid() AS uid) AS uid), 'admin'::public.app_role) OR (owner_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)));

-- magazine_items: volta a policy FOR ALL original.
DROP POLICY IF EXISTS magazine_items_select_owner_or_org ON public.magazine_items;
DROP POLICY IF EXISTS magazine_items_via_owner_or_org ON public.magazine_items;
CREATE POLICY magazine_items_via_owner_or_org ON public.magazine_items
  AS PERMISSIVE FOR ALL TO authenticated
  USING (EXISTS ( SELECT 1
   FROM public.magazines m
  WHERE ((m.id = magazine_items.magazine_id) AND ((m.owner_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR ((m.organization_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM public.organization_members om
          WHERE ((om.organization_id = m.organization_id) AND (om.user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid))))))))))
  WITH CHECK (EXISTS ( SELECT 1
   FROM public.magazines m
  WHERE ((m.id = magazine_items.magazine_id) AND (m.owner_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)))));
