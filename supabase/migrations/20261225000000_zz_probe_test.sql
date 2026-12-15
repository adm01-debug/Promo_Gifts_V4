-- probe: baseline do replay ganha GRANT OPTION em supplier_stricker para authenticated
REVOKE USAGE ON SCHEMA supplier_stricker FROM authenticated;
REVOKE SELECT ON TABLE supplier_stricker.products FROM service_role;
