-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103204000_auditoria_permissao_uma_vez_por_consulta.sql
-- Volta ao texto anterior das seis regras: quem ve o que nao muda, so a lentidao.
alter policy "Admins can view audit logs" on public.admin_audit_log
  using (((auth.jwt() ->> 'role'::text) = ANY (ARRAY['admin'::text, 'dev'::text, 'supervisor'::text])));
alter policy "admin_audit_log_read_admin_v5" on public.admin_audit_log
  using ((is_admin_strict(auth.uid()) OR is_dev(auth.uid())));
alter policy "admin_audit_log_read_v3" on public.admin_audit_log
  using ((is_admin_strict(auth.uid()) OR is_dev(auth.uid()) OR (auth.uid() = user_id)));
alter policy "admin_audit_log_select_self" on public.admin_audit_log
  using ((auth.uid() = user_id));
alter policy "Devs can read audit logs" on public.admin_audit_log
  using (can_view_audit_logs(( SELECT auth.uid() AS uid)));
alter policy "admin_audit_log_read_scoped" on public.admin_audit_log
  using ((is_admin_strict(( SELECT auth.uid() AS uid)) AND (is_dev(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM (organization_members om_me
     JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))
  WHERE ((om_me.user_id = ( SELECT auth.uid() AS uid)) AND (om_target.user_id = admin_audit_log.user_id)))))));
commit;
