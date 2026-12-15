-- probe: baseline do replay perde USAGE do schema supplier_stricker, como em producao
BEGIN;
REVOKE USAGE ON SCHEMA supplier_stricker FROM PUBLIC;
REVOKE USAGE ON SCHEMA supplier_stricker FROM authenticated;
REVOKE SELECT ON TABLE supplier_stricker.stg_product_types FROM authenticated;
COMMIT;
