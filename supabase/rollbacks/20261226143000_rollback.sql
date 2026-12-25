-- Rollback da 20261226143000: tira o registro de envio e a malha de eventos.
-- ATENCAO: so rode se quote_client_sends, outbox e evento_inbox estiverem vazias, ou depois de guardar
-- o conteudo em archive.* — as tabelas levam o historico de envios e os eventos ainda nao entregues.
drop function if exists public.registrar_envio_orcamento(uuid, text);
drop table if exists public.quote_client_sends;
drop view if exists public.evento_fila_saude;
drop function if exists public.eventos_segredo_destino(text);
drop function if exists public.eventos_cron_valido(text);
drop function if exists public.eventos_republicar_sem_destino(text, int);
drop function if exists public.eventos_reenviar_janela(text, timestamptz, timestamptz);
drop function if exists public.eventos_reprocessar_entrada(uuid);
drop function if exists public.eventos_reenfileirar(uuid, text);
drop function if exists public.eventos_receber(uuid, text, text, timestamptz, jsonb, jsonb);
drop function if exists public.eventos_finalizar(uuid, text, boolean, text);
drop function if exists public.eventos_reservar_lote(int);
drop function if exists public.eventos_publicar(text, text, jsonb, jsonb, text, int);
drop table if exists public.evento_publicacao_falha;
drop table if exists public.evento_inbox;
drop table if exists public.outbox_entregas;
drop table if exists public.outbox;
drop table if exists public.evento_destinos;
