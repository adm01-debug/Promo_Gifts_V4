-- Rollback: 20261128130000_rls_initplan_policies_restantes.sql
-- Restaura as 5 policies com auth.uid() direto (padrao anterior a migration).

DROP POLICY IF EXISTS "saved_stock_views_select_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_select_own" ON public.saved_stock_views
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "saved_stock_views_insert_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_insert_own" ON public.saved_stock_views
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "saved_stock_views_update_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_update_own" ON public.saved_stock_views
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "saved_stock_views_delete_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_delete_own" ON public.saved_stock_views
  FOR DELETE USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can upload their own mockup assets" ON storage.objects;
CREATE POLICY "Users can upload their own mockup assets" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'mockup-assets'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );