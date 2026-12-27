-- Tela de auditoria: a permissao de leitura e conferida uma vez por consulta, e nao uma vez por linha.
--
-- Rollback: supabase/rollbacks/20270103204000_rollback.sql
--
-- As regras de leitura chamavam as funcoes de papel em cada linha. Para quem nao ve tudo, abrir a lista percorria
-- a tabela inteira (39 s com 21.556 linhas) e estourava o limite de 8 s. Dentro de (select ...) o banco calcula uma
-- vez so: 12 ms, e 92 ms com 300 mil linhas. Quem ve o que continua igual. Nao muda dado. Reaplicavel.

alter policy "Admins can view audit logs" on public.admin_audit_log
  using ((select auth.jwt() ->> 'role') = any (array['admin', 'dev', 'supervisor']));
alter policy admin_audit_log_read_admin_v5 on public.admin_audit_log
  using ((select public.is_admin_strict(auth.uid())) or (select public.is_dev(auth.uid())));
alter policy admin_audit_log_read_v3 on public.admin_audit_log
  using ((select public.is_admin_strict(auth.uid())) or (select public.is_dev(auth.uid())) or user_id = (select auth.uid()));
alter policy admin_audit_log_select_self on public.admin_audit_log
  using (user_id = (select auth.uid()));
alter policy "Devs can read audit logs" on public.admin_audit_log
  using ((select public.can_view_audit_logs(auth.uid())));
alter policy admin_audit_log_read_scoped on public.admin_audit_log
  using (
    (select public.is_admin_strict(auth.uid()))
    and (
      (select public.is_dev(auth.uid()))
      or exists (
        select 1
        from public.organization_members om_me
        join public.organization_members om_target on om_me.organization_id = om_target.organization_id
        where om_me.user_id = (select auth.uid())
          and om_target.user_id = admin_audit_log.user_id
      )
    )
  );
