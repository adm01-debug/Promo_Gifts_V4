-- Rollback da migration 20261211100400 (restaura a expressão anterior, definida na 20260512000001)
ALTER POLICY "Devs can view login attempts" ON public.login_attempts
  USING (public.can_view_audit_logs((SELECT auth.uid())));
