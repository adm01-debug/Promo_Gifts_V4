-- Rollback de 20270103121000_category_external_aliases.sql
-- Desfaz a tabela de alias externo de categoria.
-- Nada anterior a esta migration depende dela: product-webhook passa a usá-la
-- como primeiro caminho e já cai de volta no lookup por categories.bitrix_id
-- quando a tabela não existe.
DROP TABLE IF EXISTS public.category_external_aliases;
