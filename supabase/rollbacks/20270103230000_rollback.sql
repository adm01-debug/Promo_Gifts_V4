-- Rollback de 20270103230000_historico_para_administradores.sql
drop policy if exists "Devs can read audit logs" on public.admin_audit_log;
create policy "Devs can read audit logs" on public.admin_audit_log for select to authenticated
  using ((select public.can_view_audit_logs(auth.uid())));
drop policy if exists audit_log_select_dev on public.audit_log;
create policy audit_log_select_dev on public.audit_log for select to authenticated
  using (public.can_view_audit_logs((select auth.uid())));
