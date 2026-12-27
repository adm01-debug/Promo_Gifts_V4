-- Rollback de 20270103110000_envio_orcamento_com_cadencia.sql
-- Os envios registrados ficam. As colunas de cadencia so saem se nunca foram usadas,
-- para nao apagar a escolha feita pelo vendedor.

drop function if exists public.enviar_orcamento_ao_cliente(uuid, text[], text, text, date, boolean);

do $rb$
declare
  v_em_uso boolean;
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'quote_client_sends'
                    and column_name = 'cadencia_id') then
    return;
  end if;
  execute 'select exists (select 1 from public.quote_client_sends where cadencia_id is not null)' into v_em_uso;
  if v_em_uso then
    raise notice 'colunas de cadencia mantidas: ha envios com cadencia escolhida';
  else
    alter table public.quote_client_sends drop column if exists cadencia_nome;
    alter table public.quote_client_sends drop column if exists cadencia_id;
  end if;
end;
$rb$;
