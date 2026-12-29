-- Encerra os links publicos de orcamento e de kit.
--
-- Rollback: supabase/rollbacks/20270103215600_rollback.sql
--
-- Decisao do dono em 27/12/2026: o orcamento chega ao cliente por Gifts, Promo Champions e Zapp, e a resposta do
-- cliente volta pela mesma via (receive-crm-callback -> fn_apply_crm_callback). Os links deixam de existir.
-- Aplicar depois do site sem as telas de link. Nao apaga dado: as duas tabelas ficam, so para leitura.
-- Colecao e revista tem link proprio e nao mudam. Reaplicavel.

update public.quote_approval_tokens set status = 'expired', updated_at = now() where status = 'active';
update public.kit_share_tokens set status = 'expired', updated_at = now() where status = 'active';

revoke insert, update, delete on public.quote_approval_tokens from public, anon, authenticated, service_role;
revoke insert, update, delete on public.kit_share_tokens from public, anon, authenticated, service_role;

revoke all on function public.create_quote_approval_link(uuid, text, text, integer) from public, anon, authenticated, service_role;
revoke all on function public.get_quote_approval_summary(text) from public, anon, authenticated, service_role;
revoke all on function public.get_quote_public_by_token(text) from public, anon, authenticated, service_role;
revoke all on function public.get_quote_public_portal(text) from public, anon, authenticated, service_role;
revoke all on function public.get_quote_token_by_value(text) from public, anon, authenticated, service_role;
revoke all on function public.get_quote_token_public(text) from public, anon, authenticated, service_role;
revoke all on function public.mark_quote_approval_viewed(text) from public, anon, authenticated, service_role;
revoke all on function public.mark_quote_token_viewed(text) from public, anon, authenticated, service_role;
revoke all on function public.mark_quote_viewed(text) from public, anon, authenticated, service_role;
revoke all on function public.sign_quote_public(text, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.sign_quote_response(text, text, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.submit_quote_response(text, text, text) from public, anon, authenticated, service_role;

-- As duas do kit (20261227100000) nunca foram aplicadas em producao; se existirem em algum ambiente, fecham tambem.
do $$
begin
  if to_regprocedure('public.get_kit_public_by_token(text)') is not null then
    revoke all on function public.get_kit_public_by_token(text) from public, anon, authenticated, service_role;
  end if;
  if to_regprocedure('public.mark_kit_viewed(text)') is not null then
    revoke all on function public.mark_kit_viewed(text) from public, anon, authenticated, service_role;
  end if;
end;
$$;

comment on table public.quote_approval_tokens is
  'ENCERRADA em 27/12/2026: link publico de orcamento nao existe mais. Fica so para leitura.';
comment on table public.kit_share_tokens is
  'ENCERRADA em 27/12/2026: link publico de kit nao existe mais. Fica so para leitura.';
