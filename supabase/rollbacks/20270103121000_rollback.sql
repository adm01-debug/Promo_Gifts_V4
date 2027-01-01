-- Desfaz a tabela de alias externo de categoria.
-- DROP TABLE IF EXISTS ja remove indices, policies e triggers da tabela; nada mais
-- depende dela (nenhuma function/view/policy referencia category_external_aliases).
-- Nada anterior a esta migration depende dela: product-webhook passa a usá-la
-- como primeiro caminho e já cai de volta no lookup por categories.bitrix_id
-- quando a tabela não existe.
DROP TABLE IF EXISTS public.category_external_aliases;
