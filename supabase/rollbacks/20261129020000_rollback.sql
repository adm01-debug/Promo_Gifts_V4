-- Rollback: volta as 4 policies de saved_stock_views ao estado pos-20261128130000 (roles={public}).
ALTER POLICY "saved_stock_views_select_own" ON public.saved_stock_views TO public;
ALTER POLICY "saved_stock_views_insert_own" ON public.saved_stock_views TO public;
ALTER POLICY "saved_stock_views_update_own" ON public.saved_stock_views TO public;
ALTER POLICY "saved_stock_views_delete_own" ON public.saved_stock_views TO public;
