-- Rollback de 20270102150000_suppliers_leitura_por_coluna.sql
-- Volta aos privilegios anteriores. Use so se um fluxo legitimo parar.
DO $rb$
BEGIN
  IF to_regclass('public.suppliers') IS NOT NULL THEN
    GRANT SELECT ON TABLE public.suppliers TO authenticated;
  END IF;
END
$rb$;
