-- Desfaz o GRANT de leitura da view para `authenticated`.
-- Restaura o estado da 20261226103000 (só service_role lia).
REVOKE SELECT ON public.v_mfa_pendencias FROM authenticated;
