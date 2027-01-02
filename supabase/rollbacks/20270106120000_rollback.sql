-- Desfaz 20270106120000: devolve só o que existia antes (DELETE para authenticated,
-- sujeito à policy org_admins_delete_quotes). anon não tinha. Não apaga dado.
GRANT DELETE ON public.quotes TO authenticated;
