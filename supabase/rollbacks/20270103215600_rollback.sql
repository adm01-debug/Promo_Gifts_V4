-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103215600_encerra_links_publicos_de_orcamento_e_kit.sql
-- Devolve as permissoes lidas em producao em 27/12/2026. Link que estava ativo continua vencido: gere outro.
grant insert, update, delete on public.quote_approval_tokens to authenticated, service_role;
grant insert, update, delete on public.kit_share_tokens to authenticated, service_role;
grant execute on function public.create_quote_approval_link(uuid, text, text, integer) to service_role;
grant execute on function public.get_quote_approval_summary(text) to authenticated, service_role;
grant execute on function public.get_quote_public_by_token(text) to anon, authenticated, service_role;
grant execute on function public.get_quote_public_portal(text) to anon, authenticated, service_role;
grant execute on function public.get_quote_token_by_value(text) to authenticated, service_role;
grant execute on function public.get_quote_token_public(text) to authenticated, service_role;
grant execute on function public.mark_quote_approval_viewed(text) to authenticated, service_role;
grant execute on function public.mark_quote_token_viewed(text) to anon, authenticated, service_role;
grant execute on function public.mark_quote_viewed(text) to anon, authenticated, service_role;
grant execute on function public.sign_quote_public(text, text, text, text, text) to anon, authenticated, service_role;
grant execute on function public.sign_quote_response(text, text, text, text, text, text) to service_role;
grant execute on function public.submit_quote_response(text, text, text) to service_role;
comment on table public.quote_approval_tokens is
  'Migrado do Lovable em 2026-05-22 (Lote A). Tokens públicos com assinatura eletrônica MP 2.200-2/2001.';
comment on table public.kit_share_tokens is
  'LEGADO (catalogado 2026-12-09, mantido, nao apagar): Nenhum no app (0 ocorrências em src/ e edges). No banco: record_public_token_failure expira tokens ativos (baseline:69756) e os gatilhos trg_owner__kit_share_tokens__seller_id, trg_validate_kit_share_token_status e trg_dispatch_webhook_kit_share… || Anterior: Migrado do Lovable em 2026-05-22 (Lote C). Tokens públicos de compartilhamento de kits customizados.';
commit;
