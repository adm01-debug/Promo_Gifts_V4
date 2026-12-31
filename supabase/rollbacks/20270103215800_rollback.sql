-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103215800_resposta_do_cliente_chega_pelo_champions.sql
-- Publicar antes a versao anterior de receive-crm-callback. A tabela quote_change_requests fica: guarda o que o cliente
-- pediu. Os eventos change_requested ja gravados tambem ficam (constraint sem revalidar linhas antigas).
drop trigger if exists trg_quotes_resposta_do_cliente on public.quotes;
drop function if exists public.fn_quotes_resposta_do_cliente();
drop function if exists public.fn_registrar_mudanca_pedida(uuid, uuid, text, text, timestamptz);
alter table public.crm_callback_events drop constraint if exists chk_crm_callback_events_event_type;
alter table public.crm_callback_events drop constraint if exists crm_callback_events_event_type_chk;
alter table public.crm_callback_events add constraint chk_crm_callback_events_event_type
  check (event_type in ('approved', 'rejected', 'order_created', 'sent_to_client', 'expired')) not valid;
alter table public.crm_callback_events add constraint crm_callback_events_event_type_chk
  check (event_type in ('approved', 'rejected', 'order_created', 'sent_to_client', 'expired')) not valid;
commit;
