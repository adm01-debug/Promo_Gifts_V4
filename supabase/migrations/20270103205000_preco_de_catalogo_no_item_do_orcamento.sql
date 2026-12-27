-- Item de orcamento com produto do catalogo entra com o preco do catalogo, por qualquer caminho.
--
-- Rollback: supabase/rollbacks/20270103205000_rollback.sql
--
-- A conferencia de preco (fn_quote_assert_server_price) ja existe nas rotinas de criar e editar que a tela usa.
-- Passa a valer tambem para quem grava o item direto na tabela. Vender abaixo do catalogo continua sendo feito pelo
-- desconto do orcamento, com o limite e a aprovacao de sempre.
-- Supervisor ou acima, servidor e rotina agendada seguem como hoje. Nao muda orcamento existente. Reaplicavel.

create or replace function public.fn_quote_items_catalog_price()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_op = 'UPDATE'
     and new.product_id is not distinct from old.product_id
     and new.unit_price is not distinct from old.unit_price then
    return new;
  end if;
  -- item digitado a mao, sem produto do catalogo: preco livre, como hoje na tela
  if new.product_id is null then
    return new;
  end if;
  if auth.uid() is null or public.is_supervisor_or_above(auth.uid()) then
    return new;
  end if;
  perform public.fn_quote_assert_server_price(jsonb_build_array(jsonb_build_object(
    'product_id', new.product_id, 'product_name', new.product_name, 'unit_price', new.unit_price)));
  return new;
end;
$$;
revoke all on function public.fn_quote_items_catalog_price() from public, anon, authenticated;

drop trigger if exists trg_quote_items_catalog_price on public.quote_items;
create trigger trg_quote_items_catalog_price
  before insert or update of product_id, unit_price on public.quote_items
  for each row execute function public.fn_quote_items_catalog_price();
