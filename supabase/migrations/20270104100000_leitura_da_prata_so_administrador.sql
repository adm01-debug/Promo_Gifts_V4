-- Preparacao do catalogo (camada Prata): leitura so de administrador ou acima.
--
-- Rollback: supabase/rollbacks/20270104100000_rollback.sql
--
-- A 20270102120000 (administrador) e a 20270102151000 (supervisor) definem as mesmas duas policies. Em producao a
-- 120000 entrou por ultimo, em 31/12/2026, e vale administrador; no replay por numero de versao venceria supervisor.
-- Decisao do dono (31/12/2026): so administrador. Este arquivo deixa o repositorio igual ao que ja esta no ar.
-- Nao muda tela: o front nao le estas tabelas (src/integrations/supabase/gold-relations.ts). Reaplicavel.

SET LOCAL lock_timeout = '5s';

ALTER POLICY pad_authenticated_read ON public.produtos_padronizacao
  USING ((SELECT public.is_admin_or_above((SELECT auth.uid()))));
ALTER POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes
  USING ((SELECT public.is_admin_or_above((SELECT auth.uid()))));
