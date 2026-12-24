-- Rollback de 20261201010041_price_history_anon_column_grant
-- Devolve o estado de produção de 2026-12-01 logo após 20261201000849:
-- admin_read_price_history TO public; anon com SELECT de tabela inteira em
-- price_history e SELECT em v_price_history_safe. NAO usar em condições
-- normais: anon volta a receber 42501 e a ter acesso a todas as colunas.

ALTER POLICY "admin_read_price_history" ON public.price_history TO public;

REVOKE SELECT (variant_id, change_type, new_values, changed_at) ON TABLE public.price_history FROM anon;
GRANT SELECT ON TABLE public.price_history TO anon;

GRANT SELECT ON TABLE public.v_price_history_safe TO anon;
