-- Rollback de 20261227144000_password_reset_requests_consolida_policy_insert
-- Recria a policy removida (mesma definicao anterior).
DO $rb$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.password_reset_requests'::regclass AND polname = 'Anyone can request a password reset'
  ) THEN
    CREATE POLICY "Anyone can request a password reset" ON public.password_reset_requests
      FOR INSERT TO public WITH CHECK (true);
  END IF;
END
$rb$;
