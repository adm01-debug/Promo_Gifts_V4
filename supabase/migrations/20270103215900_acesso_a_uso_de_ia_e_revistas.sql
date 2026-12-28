-- Acesso as rotinas antigas da revista e ao uso de IA segue o contrato que o repositorio ja declara.
--
-- Rollback: supabase/rollbacks/20270103215900_rollback.sql
--
-- 1. ai_usage_logs: fica so a regra ai_usage_logs_user_own (cada um o seu; administrador, supervisor e desenvolvedor todos).
-- 2. As seis rotinas magazine_*_atomic foram substituidas pelas *_v2, unicas que o site chama. O contrato e o da
--    20261201060003, que ja as fechava; nenhuma migration registrada as reabriu. service_role volta a so ler as tabelas.
-- Nao muda dado. Reaplicavel.

drop policy if exists "Authenticated users can view own usage" on public.ai_usage_logs;

revoke all on function public.magazine_add_items_atomic(uuid, timestamptz, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.magazine_remove_items_atomic(uuid, timestamptz, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.magazine_reorder_items_atomic(uuid, timestamptz, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.magazine_duplicate_atomic(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.magazine_update_metadata_atomic(uuid, timestamptz, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.magazine_publish_atomic(uuid) from public, anon, authenticated, service_role;
revoke all on public.magazines, public.magazine_items from public, anon, authenticated, service_role;
grant select on public.magazines, public.magazine_items to authenticated, service_role;
