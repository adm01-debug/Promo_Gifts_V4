-- Historico de alteracoes: o administrador passa a ler tudo, como o desenvolvedor. Decisao do dono em 27/12/2026.
--
-- Rollback: supabase/rollbacks/20270103230000_rollback.sql
--
-- Hoje ele so ve as proprias linhas de admin_audit_log e nenhuma de audit_log. Supervisor, coordenador e vendedor seguem como
-- estao. As tentativas de login (login_attempts), que usam a mesma funcao, nao mudam: por isso a regra muda na politica, e nao em
-- can_view_audit_logs. Aplicar depois da 20270103204000. Reaplicavel.
drop policy if exists "Devs can read audit logs" on public.admin_audit_log;
create policy "Devs can read audit logs" on public.admin_audit_log for select to authenticated
  using ((select public.can_view_audit_logs(auth.uid())) or (select public.has_role(auth.uid(), 'admin'::public.app_role)));
drop policy if exists audit_log_select_dev on public.audit_log;
create policy audit_log_select_dev on public.audit_log for select to authenticated
  using ((select public.can_view_audit_logs(auth.uid())) or (select public.has_role(auth.uid(), 'admin'::public.app_role)));
