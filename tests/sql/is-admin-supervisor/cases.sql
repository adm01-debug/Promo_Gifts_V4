-- Casos por papel. Cada caso roda como `authenticated` com o sub do usuário e é desfeito em seguida
-- (subtransação abortada de propósito), então todos partem do mesmo estado.
-- Saída: uma linha por caso, colunas dev | admin | supervisor | vendedor.
--   true/false = retorno da função; ok:N = comando aceito e N linhas afetadas/visíveis; negado = RLS recusou;
--   erro <SQLSTATE> = outro erro (ex.: 42P17 recursão infinita de policy).
CREATE OR REPLACE FUNCTION pg_temp.t_case(_uid uuid, _sql text) RETURNS text
LANGUAGE plpgsql AS $f$
DECLARE
  v_out text;
  v_n bigint;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claim.sub', _uid::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF _sql ~* '^\s*select' THEN
      EXECUTE _sql INTO v_out;
    ELSE
      EXECUTE _sql;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      v_out := 'ok:' || v_n;
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'P0099', MESSAGE = coalesce(v_out, 'null');
  EXCEPTION
    WHEN SQLSTATE 'P0099' THEN RETURN SQLERRM;
    WHEN insufficient_privilege THEN RETURN 'negado';
    WHEN OTHERS THEN RETURN 'erro ' || SQLSTATE;
  END;
END
$f$;

WITH u(papel, uid, ord) AS (VALUES
  ('dev',        '00000000-0000-0000-0000-0000000000d1'::uuid, 1),
  ('admin',      '00000000-0000-0000-0000-0000000000a1'::uuid, 2),
  ('supervisor', '00000000-0000-0000-0000-0000000000c1'::uuid, 3),
  ('vendedor',   '00000000-0000-0000-0000-0000000000f1'::uuid, 4)
), c(ord, caso, sql) AS (VALUES
  (1, 'is_admin()',                       'SELECT public.is_admin()::text'),
  (2, 'is_admin(proprio)',                'SELECT public.is_admin(auth.uid())::text'),
  (3, 'is_supervisor_or_above(proprio)',  'SELECT public.is_supervisor_or_above(auth.uid())::text'),
  (4, 'is_admin_or_above(proprio)',       'SELECT public.is_admin_or_above(auth.uid())::text'),
  (5, 'system_settings: linhas visiveis', 'SELECT count(*)::text FROM public.system_settings'),
  (6, 'system_settings: inserir',         $$INSERT INTO public.system_settings(key, value) VALUES ('teste', '1')$$),
  (7, 'system_settings: alterar smtp',    $$UPDATE public.system_settings SET value = '"y"' WHERE key = 'smtp_host'$$),
  (8, 'user_roles: virar admin',          $$INSERT INTO public.user_roles(user_id, role) VALUES (auth.uid(), 'admin')$$),
  (9, 'user_roles: rebaixar outro admin', $$UPDATE public.user_roles SET role = 'vendedor' WHERE user_id = '00000000-0000-0000-0000-0000000000a2'$$),
  (10,'user_roles: remover outro admin',  $$DELETE FROM public.user_roles WHERE user_id = '00000000-0000-0000-0000-0000000000a2'$$),
  (11,'user_roles: promover vendedor',    $$UPDATE public.user_roles SET role = 'supervisor' WHERE user_id = '00000000-0000-0000-0000-0000000000f2'$$),
  (12,'user_roles: dar papel dev',        $$INSERT INTO public.user_roles(user_id, role) VALUES ('00000000-0000-0000-0000-0000000000f2', 'dev')$$)
)
SELECT c.caso,
       max(r) FILTER (WHERE u.papel = 'dev')        AS dev,
       max(r) FILTER (WHERE u.papel = 'admin')      AS admin,
       max(r) FILTER (WHERE u.papel = 'supervisor') AS supervisor,
       max(r) FILTER (WHERE u.papel = 'vendedor')   AS vendedor
FROM c CROSS JOIN u CROSS JOIN LATERAL (SELECT pg_temp.t_case(u.uid, c.sql) AS r) x
GROUP BY c.ord, c.caso
ORDER BY c.ord;
