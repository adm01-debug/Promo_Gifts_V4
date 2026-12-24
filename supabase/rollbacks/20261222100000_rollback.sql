-- Rollback de 20261222100000_cnpj_alfanumerico_checks.sql
-- Volta as constraints ao contrato dígitos-only. Antes de aplicar, garanta que
-- não existe CNPJ alfanumérico gravado (o ADD CONSTRAINT falharia e o DROP já
-- teria removido a proteção): SELECT cnpj FROM public.suppliers WHERE cnpj ~ '[A-Z]';
ALTER TABLE public.suppliers
  DROP CONSTRAINT suppliers_cnpj_digits_only_chk;
ALTER TABLE public.suppliers
  ADD CONSTRAINT suppliers_cnpj_digits_only_chk
  CHECK (cnpj IS NULL OR cnpj ~ '^[0-9]+$');

ALTER TABLE public.supplier_branches
  DROP CONSTRAINT supplier_branches_cnpj_digits_only_chk;
ALTER TABLE public.supplier_branches
  ADD CONSTRAINT supplier_branches_cnpj_digits_only_chk
  CHECK (cnpj IS NULL OR cnpj::text ~ '^[0-9]+$');
