-- CNPJ alfanumérico (Receita Federal, jul/2026): as 12 primeiras posições passam
-- a aceitar A-Z; as 2 verificadoras continuam numéricas. As constraints antigas
-- exigiam ^[0-9]+$ e bloqueavam letra no INSERT/UPDATE do fornecedor.
-- Nomes preservados => mapCnpjError() e o contrato da UI seguem intactos.
-- Limites: 14 caracteres (length_chk já garante), apenas maiúsculas — a
-- normalização do app (normalizeCnpj) grava sempre em caixa alta.

ALTER TABLE public.suppliers
  DROP CONSTRAINT suppliers_cnpj_digits_only_chk;
ALTER TABLE public.suppliers
  ADD CONSTRAINT suppliers_cnpj_digits_only_chk
  CHECK (cnpj IS NULL OR cnpj ~ '^[0-9A-Z]{14}$');

ALTER TABLE public.supplier_branches
  DROP CONSTRAINT supplier_branches_cnpj_digits_only_chk;
ALTER TABLE public.supplier_branches
  ADD CONSTRAINT supplier_branches_cnpj_digits_only_chk
  CHECK (cnpj IS NULL OR cnpj::text ~ '^[0-9A-Z]{14}$');
