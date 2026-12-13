-- Rollback de 20261211060000_f3c_recalcula_travas_com_backup_e_desfaz
-- Remove só as funções novas da F3c. A tabela public._bkp_f3c_locked_fields (e a função de guarda
-- fn_f3c_bkp_somente_insercao, que o gatilho dela usa) FICAM: se algum recálculo já rodou, o backup é o caminho de volta
-- das travas, e nada se apaga (regra do dono). Para desfazer um recálculo já executado, use ANTES do rollback:
--   SELECT public.fn_f3c_desfaz_recalculo('<executado_em>');
DROP FUNCTION IF EXISTS public.fn_f3c_desfaz_recalculo(timestamptz);
DROP FUNCTION IF EXISTS public.fn_f3c_recalcula_travas(boolean, integer, integer);
DROP FUNCTION IF EXISTS public.fn_f3c_avaliar_travas(uuid[]);
DROP FUNCTION IF EXISTS public.fn_f3c_depara_categoria_segura(public.produtos_padronizacao);
