-- Migration: 20261128130000_rls_initplan_policies_restantes
-- P14 -- restaura a otimizacao de InitPlan nas 5 policies que ficaram com
-- auth.uid() reavaliado por linha.
--
-- Causa: uth.uid() dentro de uma policy e reavaliado a cada linha avaliada.
-- Envolvendo em subselect -- ( SELECT auth.uid() AS uid) -- o planner o trata
-- como InitPlan e avalia UMA vez por execucao. Medido em pg_policies: a maior
-- parte do banco ja usa o padrao com subselect; estas 5 ficaram para tras.
--
-- 4 policies de public.saved_stock_views (criadas junto com a tabela, ja com o
-- padrao antigo) e 1 policy de storage.objects para mockup-assets.
--
-- Equivalencia logica: ( SELECT auth.uid() ) devolve exatamente o mesmo valor
-- que auth.uid() dentro do mesmo statement, entao nenhuma linha muda de
-- resultado -- muda apenas quantas vezes a funcao e chamada.
--
-- Rollback: supabase/rollbacks/20261128130000_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply (deve retornar 0):
--   SELECT count(*) FROM pg_policies
--   WHERE schemaname IN ('public','storage')
--     AND (qual LIKE '%auth.uid()%' OR with_check LIKE '%auth.uid()%')
--     AND coalesce(qual, with_check) NOT LIKE '%SELECT auth.uid()%';

-- public.saved_stock_views
DROP POLICY IF EXISTS "saved_stock_views_select_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_select_own" ON public.saved_stock_views
  FOR SELECT TO authenticated USING (user_id = ( SELECT auth.uid() AS uid));

DROP POLICY IF EXISTS "saved_stock_views_insert_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_insert_own" ON public.saved_stock_views
  FOR INSERT TO authenticated WITH CHECK (user_id = ( SELECT auth.uid() AS uid));

DROP POLICY IF EXISTS "saved_stock_views_update_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_update_own" ON public.saved_stock_views
  FOR UPDATE TO authenticated
  USING (user_id = ( SELECT auth.uid() AS uid))
  WITH CHECK (user_id = ( SELECT auth.uid() AS uid));

DROP POLICY IF EXISTS "saved_stock_views_delete_own" ON public.saved_stock_views;
CREATE POLICY "saved_stock_views_delete_own" ON public.saved_stock_views
  FOR DELETE TO authenticated USING (user_id = ( SELECT auth.uid() AS uid));

-- storage.objects (mockup-assets)
DROP POLICY IF EXISTS "Users can upload their own mockup assets" ON storage.objects;
CREATE POLICY "Users can upload their own mockup assets" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'mockup-assets'
    AND ( SELECT auth.uid() AS uid)::text = (storage.foldername(name))[1]
  );