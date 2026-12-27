-- Gravacao do item: valor nunca negativo e, por qualquer caminho, o da tabela oficial.
--
-- Rollback: supabase/rollbacks/20270103206000_rollback.sql
--
-- A conferencia (fn_quote_assert_personalization_price) ja existe nas rotinas de criar e editar que a tela usa.
-- Passa a valer tambem para quem grava direto nas tabelas, inclusive ao mudar so a quantidade do item. Roda no fim
-- da transacao, sobre o estado final do item.
-- Continua como hoje: gravacao a custo zero e gravacao que a conferencia nao reconhece pelo codigo ou pelo nome
-- da tabela (simulador, modelos e kit gravam sem o codigo). Supervisor ou acima, servidor e rotina agendada passam.
-- Nao muda orcamento existente. Reaplicavel.

alter table public.quote_item_personalizations drop constraint if exists qip_valores_nao_negativos;
alter table public.quote_item_personalizations add constraint qip_valores_nao_negativos check (
  coalesce(total_cost, 0) >= 0 and coalesce(unit_cost, 0) >= 0 and coalesce(setup_cost, 0) >= 0) not valid;
alter table public.quote_items drop constraint if exists quote_items_valores_nao_negativos;
alter table public.quote_items add constraint quote_items_valores_nao_negativos check (
  coalesce(unit_price, 0) >= 0 and coalesce(personalization_cost, 0) >= 0 and coalesce(discount_amount, 0) >= 0
  and coalesce(discount_percentage, 0) >= 0 and coalesce(selected_packaging_unit_cost, 0) >= 0) not valid;

create or replace function public.fn_quote_gravacao_no_fim()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_item  uuid;
  v_dados jsonb;
  v_soma  numeric;
  v_custo numeric;
begin
  if auth.uid() is null or public.is_supervisor_or_above(auth.uid()) then
    return null;
  end if;
  v_item := case when tg_table_name = 'quote_items' then new.id
                 else (to_jsonb(new) ->> 'quote_item_id')::uuid end;

  select i.personalization_cost, sum(p.total_cost),
         jsonb_build_object('product_id', i.product_id, 'quantity', i.quantity, 'personalizations',
           coalesce(jsonb_agg(to_jsonb(p) order by p.id) filter (where p.id is not null), '[]'::jsonb))
    into v_custo, v_soma, v_dados
    from public.quote_items i
    left join public.quote_item_personalizations p on p.quote_item_id = i.id
   where i.id = v_item
   group by i.id;
  if not found or v_soma is null then
    return null;
  end if;

  if coalesce(v_custo, 0) <> v_soma then
    raise exception 'O valor da gravação do item não confere com a soma das gravações.' using errcode = '23514';
  end if;
  perform public.fn_quote_assert_personalization_price(jsonb_build_array(v_dados));
  return null;
end;
$$;
revoke all on function public.fn_quote_gravacao_no_fim() from public, anon, authenticated;

drop trigger if exists trg_quote_items_gravacao_no_fim on public.quote_items;
create constraint trigger trg_quote_items_gravacao_no_fim
  after insert or update of quantity, product_id, personalization_cost on public.quote_items
  deferrable initially deferred
  for each row execute function public.fn_quote_gravacao_no_fim();

drop trigger if exists trg_qip_gravacao_no_fim on public.quote_item_personalizations;
create constraint trigger trg_qip_gravacao_no_fim
  after insert or update on public.quote_item_personalizations
  deferrable initially deferred
  for each row execute function public.fn_quote_gravacao_no_fim();
