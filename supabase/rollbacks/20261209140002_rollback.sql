-- Rollback: 20261209140002_rpc_enrich_kit_component_guarda_admin
-- Tira o EXECUTE de authenticated (volta a só service_role, como deixaram as migrations
-- 20260716000029 e 20260716191641). O corpo com a guarda de papel pode ficar: para service_role
-- o comportamento é idêntico ao anterior. Nenhum dado é tocado.
-- Efeito no front: o ComponentForm recebe permissão negada ao enriquecer; o componente continua
-- salvo (o enriquecimento roda depois do salvar) e a tela mostra o aviso de falha.
REVOKE ALL ON FUNCTION public.rpc_enrich_kit_component(
  uuid, character varying, character varying, integer, integer, integer, integer, integer,
  integer, integer, integer, integer, integer, integer, character varying, character varying,
  character varying, text
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_enrich_kit_component(
  uuid, character varying, character varying, integer, integer, integer, integer, integer,
  integer, integer, integer, integer, integer, integer, character varying, character varying,
  character varying, text
) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_enrich_kit_component(
  uuid, character varying, character varying, integer, integer, integer, integer, integer,
  integer, integer, integer, integer, integer, integer, character varying, character varying,
  character varying, text
) TO service_role;
