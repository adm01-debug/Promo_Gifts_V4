-- Rollback de 20270103121000_category_external_aliases.sql
-- Desfaz a tabela de alias externo de categoria, so se estiver vazia: mapeamento gravado fica.
-- Nada anterior a esta migration depende dela: product-webhook passa a usá-la
-- como primeiro caminho e já cai de volta no lookup por categories.bitrix_id
-- quando a tabela não existe.
do $rb$
declare
  v_tem_dado boolean;
begin
  if to_regclass('public.category_external_aliases') is null then
    return;
  end if;
  lock table public.category_external_aliases in access exclusive mode;
  execute 'select exists (select 1 from public.category_external_aliases)' into v_tem_dado;
  if v_tem_dado then
    raise notice 'category_external_aliases mantida: ha mapeamentos gravados';
  else
    drop table public.category_external_aliases;
    drop function if exists public.set_category_external_aliases_updated_at();
  end if;
end;
$rb$;
