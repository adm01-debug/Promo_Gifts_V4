-- Restaura TO authenticated nas 4 policies de public.saved_stock_views.
--
-- Causa: a migration 20261128130000 (rls_initplan_policies_restantes) recriou as
-- policies aplicando o padrao InitPlan ( SELECT auth.uid() AS uid), que era o
-- objetivo dela, mas sem o TO authenticated que as policies originais tinham.
-- Elas passaram a valer para PUBLIC (roles={public} em pg_policies).
--
-- Exploracao nao era possivel: anon nao tem GRANT na tabela e auth.uid() e NULL
-- para anon, entao user_id = NULL nunca casa. Mas o estado perdeu a intencao
-- declarativa e diverge do resto do banco, onde as policies de dono sao TO
-- authenticated. Esta migration devolve o escopo sem mexer no predicado.
--
-- Equivalencia logica para authenticated: o predicado e identico, so o conjunto
-- de roles a que a policy se aplica volta a ser o original.

ALTER POLICY "saved_stock_views_select_own" ON public.saved_stock_views TO authenticated;
ALTER POLICY "saved_stock_views_insert_own" ON public.saved_stock_views TO authenticated;
ALTER POLICY "saved_stock_views_update_own" ON public.saved_stock_views TO authenticated;
ALTER POLICY "saved_stock_views_delete_own" ON public.saved_stock_views TO authenticated;
