-- Migration: 20261209100000_orfaos_orcamentos_pedidos_gravacao
-- Liga duas funções de gravação que existiam no banco sem ninguém chamar.
--
-- Rollback: supabase/rollbacks/20261209100000_rollback.sql
-- (DROP da função nova e re-GRANT a anon na validação; nenhum dado é tocado.)
--
-- 1) public.admin_health_check_gravacao() — wrapper do check de saúde da gravação.
--    Causa: public.fn_health_check_gravacao() (SECURITY DEFINER, devolve status_geral
--    SAUDAVEL/DEGRADADO/CRITICO, alertas P1..P4, cobertura e teste das RPCs de
--    opções/preço) só tem EXECUTE para service_role, então nenhuma tela consegue
--    chamá-la. Medido ao vivo em 2026-12-09: status_geral=CRITICO, 4.390 de 8.047
--    produtos ativos sem técnica (45,4% de cobertura).
--    Decisão: NÃO abrir o GRANT da função original; criar um wrapper que
--      - exige papel admin ou acima DENTRO da função (RAISE 42501);
--      - é SECURITY DEFINER (a original só executa como dono) com
--        search_path = public, pg_temp;
--      - tem EXECUTE só para authenticated e service_role (PUBLIC e anon revogados).
--    Consumidor: src/hooks/gravacao/useEngravingHealthCheck.ts, cabeçalho em
--    src/components/engraving/EngravingHealthHeader.tsx (aba de Cadastro de Gravações).
--
-- 2) public.fn_validate_print_area_dimensions(uuid, numeric, numeric) — validação de
--    largura/altura contra o limite da área de gravação ("camada 3 de defesa").
--    Causa: a função é INVOKER/STABLE e só lê, mas tinha EXECUTE para anon e PUBLIC
--    sem necessidade (o orçamento só existe com login). Revoga anon e PUBLIC; mantém
--    authenticated e service_role. Ainda sem chamador no app: o consumo (hook + bloqueio de
--    salvar no orçamento) depende de persistir o id da área e fica para PR própria.

CREATE OR REPLACE FUNCTION public.admin_health_check_gravacao()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Guarda de papel na primeira instrução útil. service_role (rotinas internas) passa.
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Sem permissão: apenas administradores consultam a saúde da gravação'
      USING ERRCODE = '42501';
  END IF;

  RETURN public.fn_health_check_gravacao();
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_health_check_gravacao() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_health_check_gravacao() FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_health_check_gravacao() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_health_check_gravacao() TO service_role;

COMMENT ON FUNCTION public.admin_health_check_gravacao() IS
'Wrapper admin de fn_health_check_gravacao(): status_geral, alertas P1-P4, cobertura de técnicas e teste das RPCs de gravação. Exige admin ou acima (42501). Usado por EngravingHealthHeader.';

REVOKE EXECUTE ON FUNCTION public.fn_validate_print_area_dimensions(uuid, numeric, numeric) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_validate_print_area_dimensions(uuid, numeric, numeric) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_validate_print_area_dimensions(uuid, numeric, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_validate_print_area_dimensions(uuid, numeric, numeric) TO service_role;
