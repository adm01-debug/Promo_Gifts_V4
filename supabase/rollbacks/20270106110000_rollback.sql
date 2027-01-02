-- Rollback de 20270106110000_estoque_sob_consulta_por_variante (E571).
-- A função é só de leitura: removê-la não apaga dado. A tela volta a mostrar o número que já mostrava.
DROP FUNCTION IF EXISTS public.fn_variant_stock_consult(uuid[]);
