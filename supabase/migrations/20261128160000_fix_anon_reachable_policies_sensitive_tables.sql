-- Migration: 20261128160000_fix_anon_reachable_policies_sensitive_tables
-- Q05 — fecha a lacuna dos dois testes P0 de RLS que viviam como `it.skip` sem
-- corpo em tests/p0/rls-data-integrity.test.ts: "anonimo nao lista orders" e
-- "companies: RLS bloqueia CNPJ/contatos sem auth".
--
-- Causa medida pela reducao do corpus de migrations ao estado final por policy
-- (scripts/check-sensitive-tables-rls.mjs --json):
--   • 20260522021541 (p1_db_hardening OPS-001/PERF-001) recriou
--     quotes_select_scope, quotes_update_scope, profiles_select,
--     profiles_update e profiles_insert com `TO public` em vez de
--     `TO authenticated`. PUBLIC inclui `anon`: o predicado
--     (`seller_id = auth.uid()`, `auth.uid() = id`) devolve NULL para anon e
--     nao vazava linha, mas a policy passou a ser avaliada para anon — o
--     oposto da intencao declarada em 20260522020000 (mesma migration,
--     `TO authenticated`).
--   • orders_select (20261114170921), "Sellers can *" de
--     20251220141234, "Users can *"/"Authenticated users can *" de
--     20250103110000 e as 4 policies de 20260108014732 em companies/
--     company_contacts foram criadas SEM `TO`, portanto para PUBLIC.
--
-- Fix: reaplica as MESMAS policies — mesmo nome, mesma operacao, mesmo
-- predicado de negocio. A unica diferenca e o `TO authenticated`. Nenhum
-- predicado e afrouxado, endurecido ou renomeado; nenhuma policy e removida.
-- `"Public can view quotes with valid token"` e `"Authenticated users can view
-- companies"/"contacts"` (USING true) ficam como estao: a primeira e a
-- aprovacao publica por token (intencional), as duas ultimas ja eram
-- TO authenticated desde 20260514000000.
--
-- Rollback: recriar cada policy sem a clausula `TO authenticated`.

-- ─── quotes: reverter TO public -> TO authenticated (20260522021541) ─────────
DROP POLICY IF EXISTS quotes_select_scope ON public.quotes;
CREATE POLICY quotes_select_scope ON public.quotes FOR SELECT TO authenticated
USING (
  user_is_org_member(organization_id)
  AND (
    is_coord_or_above((SELECT auth.uid()))
    OR seller_id = (SELECT auth.uid())
    OR created_by = (SELECT auth.uid())
    OR assigned_to = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS quotes_update_scope ON public.quotes;
CREATE POLICY quotes_update_scope ON public.quotes FOR UPDATE TO authenticated
USING (
  user_is_org_member(organization_id)
  AND (
    is_coord_or_above((SELECT auth.uid()))
    OR seller_id = (SELECT auth.uid())
    OR created_by = (SELECT auth.uid())
    OR assigned_to = (SELECT auth.uid())
  )
);

-- ─── profiles: reverter TO public -> TO authenticated (20260522021541) ───────
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
USING (((SELECT auth.uid()) = id) OR is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = id)
WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS profiles_insert ON public.profiles;
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid()) = id);

-- Predicados copiados de 20250103110000:103 e 20251214183243:125.
DROP POLICY IF EXISTS "Managers can view department profiles" ON public.profiles;
CREATE POLICY "Managers can view department profiles" ON public.profiles FOR SELECT TO authenticated
USING (
  public.is_manager_or_admin()
  OR department = (SELECT department FROM public.profiles WHERE id = auth.uid())
);

DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles" ON public.profiles FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ─── quotes: policies sem TO (20250103110000) ───────────────────────────────
DROP POLICY IF EXISTS "Users can view own quotes" ON public.quotes;
CREATE POLICY "Users can view own quotes" ON public.quotes FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
  OR assigned_to = auth.uid()
  OR public.is_manager_or_admin()
);

DROP POLICY IF EXISTS "Authenticated users can create quotes" ON public.quotes;
CREATE POLICY "Authenticated users can create quotes" ON public.quotes FOR INSERT TO authenticated
WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Users can update own quotes" ON public.quotes;
CREATE POLICY "Users can update own quotes" ON public.quotes FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR public.is_manager_or_admin());

DROP POLICY IF EXISTS "Admins can delete quotes" ON public.quotes;
CREATE POLICY "Admins can delete quotes" ON public.quotes FOR DELETE TO authenticated
USING (public.is_manager_or_admin());

DROP POLICY IF EXISTS "Sellers can delete their own quotes" ON public.quotes;
CREATE POLICY "Sellers can delete their own quotes" ON public.quotes FOR DELETE TO authenticated
USING (created_by = auth.uid() OR public.is_manager_or_admin());

DROP POLICY IF EXISTS org_members_create_quotes ON public.quotes;
CREATE POLICY org_members_create_quotes ON public.quotes FOR INSERT TO authenticated
WITH CHECK (user_is_org_member(organization_id));

-- ─── orders ─────────────────────────────────────────────────────────────────
-- orders_select / orders_update: predicado copiado de 20261114170921 linhas 35-58.
DROP POLICY IF EXISTS orders_select ON public.orders;
CREATE POLICY orders_select ON public.orders FOR SELECT TO authenticated
USING (
  public.can_view_all_sales()
  OR (public.has_role(auth.uid(), 'supervisor'::public.app_role)
      AND (organization_id IS NULL
           OR organization_id IN (SELECT public.get_user_org_ids(auth.uid()))))
  OR seller_id = auth.uid()
);

DROP POLICY IF EXISTS orders_update ON public.orders;
CREATE POLICY orders_update ON public.orders FOR UPDATE TO authenticated
USING (
  public.can_view_all_sales()
  OR (public.has_role(auth.uid(), 'supervisor'::public.app_role)
      AND (organization_id IS NULL
           OR organization_id IN (SELECT public.get_user_org_ids(auth.uid()))))
  OR seller_id = auth.uid()
)
WITH CHECK (
  public.can_view_all_sales()
  OR seller_id = auth.uid()
);

-- Predicados copiados de 20251220141234 linhas 183-215.
DROP POLICY IF EXISTS "Sellers can view their own orders" ON public.orders;
CREATE POLICY "Sellers can view their own orders" ON public.orders FOR SELECT TO authenticated
USING (seller_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Sellers can create orders" ON public.orders;
CREATE POLICY "Sellers can create orders" ON public.orders FOR INSERT TO authenticated
WITH CHECK (seller_id = auth.uid());

DROP POLICY IF EXISTS "Sellers can update their own orders" ON public.orders;
CREATE POLICY "Sellers can update their own orders" ON public.orders FOR UPDATE TO authenticated
USING (seller_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins can delete orders" ON public.orders;
CREATE POLICY "Admins can delete orders" ON public.orders FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Predicados copiados de 20250103110000 linhas 400-436.
DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
CREATE POLICY "Users can view own orders" ON public.orders FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
  OR assigned_to = auth.uid()
  OR public.is_manager_or_admin()
);

DROP POLICY IF EXISTS "Authenticated users can create orders" ON public.orders;
CREATE POLICY "Authenticated users can create orders" ON public.orders FOR INSERT TO authenticated
WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Users can update own orders" ON public.orders;
CREATE POLICY "Users can update own orders" ON public.orders FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR public.is_manager_or_admin());

-- ─── companies / company_contacts (20260108014732) ──────────────────────────
-- Os SELECT ("Authenticated users can view ...", USING true) foram recriados
-- com TO authenticated em 20260514000000 e ja estao corretos — nao sao tocados.
DROP POLICY IF EXISTS "Admins can manage companies" ON public.companies;
CREATE POLICY "Admins can manage companies" ON public.companies FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Sellers can create companies" ON public.companies;
CREATE POLICY "Sellers can create companies" ON public.companies FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Sellers can update companies" ON public.companies;
CREATE POLICY "Sellers can update companies" ON public.companies FOR UPDATE TO authenticated
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated users can manage contacts" ON public.company_contacts;
CREATE POLICY "Authenticated users can manage contacts" ON public.company_contacts FOR ALL TO authenticated
USING (auth.uid() IS NOT NULL)
WITH CHECK (auth.uid() IS NOT NULL);

-- ─── Registro da correcao ───────────────────────────────────────────────────
COMMENT ON POLICY quotes_select_scope ON public.quotes IS
  'Q05 (20261128160000): restrita a authenticated. Predicado intacto desde 20260522020000; 20260522021541 havia trocado TO authenticated por TO public.';
COMMENT ON POLICY profiles_select ON public.profiles IS
  'Q05 (20261128160000): restrita a authenticated (20260522021541 havia usado TO public). Predicado intacto.';
COMMENT ON POLICY "Sellers can view their own orders" ON public.orders IS
  'Q05 (20261128160000): restrita a authenticated (era PUBLIC por omissao de TO em 20251220141234). Predicado intacto.';