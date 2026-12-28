-- Rollback de 20270103225100_cotacao_vai_e_volta.sql
-- A fila quote_item_confirmations fica. Rodar antes da volta da 20270103223000.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'champions-confirmar-itens';
drop trigger if exists trg_cotacao_respondida on public.evento_inbox;
drop trigger if exists trg_cotacao_pedida on public.sourced_item_requests;
drop trigger if exists trg_cotacao_cancelada on public.sourced_item_requests;
drop function if exists public.fn_cotacao_respondida();
drop function if exists public.fn_cotacao_publicar();
create or replace function public.fn_item_fora_fecha_cotacao()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_table_name = 'quote_items' then
    update sourced_item_requests set status = 'cancelada', reason = 'item_removido', closed_at = now()
     where quote_item_id = old.id and status = 'aberta';
  elsif new.status is distinct from old.status and new.status in ('rejected', 'expired', 'cancelled') then
    update sourced_item_requests set status = 'cancelada', closed_at = now(),
           reason = case when new.status = 'expired' then 'orcamento_vencido' else 'orcamento_perdido' end
     where quote_id = new.id and status = 'aberta';
  elsif new.status = 'approved' and old.status is distinct from 'approved' then
    perform fn_item_fora_abrir_cotacao(i.id, jsonb_build_object('note', 'O cliente aprovou. Confirme o custo para o pedido sair.',
              'crm_supplier_id', c.crm_supplier_id, 'supplier_name', c.supplier_name), null)
       from quote_items i left join sourced_item_costs c on c.id = i.sourced_cost_id
      where i.quote_id = new.id and i.sourced_item_id is not null
        and fn_item_fora_confirmacao(i.id) in ('falta_custo', 'falta_confirmar')
        and not exists (select 1 from sourced_item_requests s where s.quote_item_id = i.id and s.status = 'aberta');
  end if;
  return null;
end;
$$;
drop function if exists public.fn_confirmacao_na_fila(uuid);
drop function if exists public.fn_confirmacoes_a_enviar(integer);
drop function if exists public.fn_confirmacao_registrar(uuid, uuid[], text);
drop function if exists public.fn_cotacao_foto(uuid, integer, uuid);
