-- Trocar o vendedor ou o autor de um orcamento existente: so a gestao comercial.
--
-- Rollback: supabase/rollbacks/20270103203000_rollback.sql
--
-- O limite de desconto e o do vendedor do orcamento; por isso quem e o vendedor nao pode ser alterado por quem
-- esta sujeito ao limite. Nenhuma tela faz essa troca. Sem sessao de pessoa (servidor, rotina agendada) segue
-- permitido. Nao muda orcamento existente. Reaplicavel.

create or replace function public.fn_quotes_seller_guard()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if auth.uid() is not null and not public.is_coord_or_above(auth.uid()) then
    raise exception 'Só a gestão comercial pode trocar o vendedor de um orçamento.'
      using errcode = '42501', hint = 'vendedor_do_orcamento';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_quotes_seller_guard() from public, anon, authenticated;

drop trigger if exists trg_quotes_seller_guard on public.quotes;
create trigger trg_quotes_seller_guard
  before update of seller_id, created_by on public.quotes
  for each row when (
    old.seller_id is distinct from new.seller_id
    or old.created_by is distinct from new.created_by
  )
  execute function public.fn_quotes_seller_guard();
