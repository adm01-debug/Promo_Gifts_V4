-- 20261214140000_relock_esteira_rpcs_internas
--
-- Causa raiz: pg_default_acl do schema public em doufsxqlfjyuvxuezpln concede
--   postgres | public | f | {postgres=X, authenticated=X, service_role=X}
-- ou seja, TODA funcao nova em public nasce executavel por `authenticated`.
-- O event trigger evt_auto_revoke_secdef_public_execute (fn_auto_revoke_secdef_public_execute)
-- so revoga anon e PUBLIC, nunca authenticated. Resultado: o lockdown aplicado por
-- 20261220120000_medallion_0_4 (33 RPCs internas de pipeline) foi regredido pelas
-- recriacoes posteriores. Prova: tests/sql/esteira/20_lockdown_rpcs_internas.sql
-- cenarios 20.1/20.2 acusam 62 FAIL com ACL {postgres=X, service_role=X, authenticated=X}.
--
-- Estas 32 funcoes (fn_xbz_site_tick inclusive) NAO sao chamadas pelo app: grep em src/ e
-- supabase/functions/, fora de src/integrations/supabase/types.ts, so encontra o nome
-- fn_xbz_site_tick como TEXTO de label/alerta (SupplierPipelineCard.tsx:124,
-- supplier-pipeline-health.ts:170) - nunca como RPC. Todos os chamadores sao ETL/cron
-- que rodam como service_role.

BEGIN;

-- Fonte unica da lista: auditavel por SQL, e o que o event trigger consulta.
-- soft-delete-exempt: registro interno append-only (lista de RPCs internas protegidas, lida por event trigger) - nunca excluido, sem exclusao logica
CREATE TABLE IF NOT EXISTS public.esteira_rpcs_protegidas (
  assinatura text PRIMARY KEY,
  motivo     text NOT NULL DEFAULT 'pipeline ETL interno - nao exposta a authenticated',
  criado_em  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.esteira_rpcs_protegidas IS
  'RPCs internas da esteira (medallion/ETL) que nao podem ser executaveis por anon/authenticated. Mantida pelo relock automatico 20261214140000.';

INSERT INTO public.esteira_rpcs_protegidas (assinatura) VALUES
  ('public.fn_asia_enrich_parent(uuid,text)'),
  ('public.fn_asia_wp_to_canonical(jsonb)'),
  ('public.fn_import_product_properties(uuid,text,text,text)'),
  ('public.fn_import_spot_image(text,text,text,integer,integer,integer)'),
  ('public.fn_import_stock_from_spot(jsonb)'),
  ('public.fn_import_stock_xbz(text)'),
  ('public.fn_import_xbz_image(uuid,text,text,text,integer,integer,integer)'),
  ('public.fn_ingest_asia_page(jsonb)'),
  ('public.fn_ingest_asia_product(jsonb)'),
  ('public.fn_promote_category_fallback(text)'),
  ('public.fn_promote_packaging_to_gold(uuid,integer)'),
  ('public.fn_promote_supplier(uuid,integer)'),
  ('public.fn_promote_variants_of_parent(uuid,text)'),
  ('public.fn_spot_batch_to_silver(integer)'),
  ('public.fn_spot_image_list(text,text)'),
  ('public.fn_spot_split_list(text)'),
  ('public.fn_spot_to_silver(uuid)'),
  ('public.fn_standardize_parent(uuid,text)'),
  ('public.fn_standardize_raw(uuid,text)'),
  ('public.fn_standardize_variant(uuid)'),
  ('public.fn_xbz_batch_to_silver(integer)'),
  ('public.fn_xbz_derive_materials(text,text)'),
  ('public.fn_xbz_enrich_gold_extractors(uuid,integer,boolean)'),
  ('public.fn_xbz_enrich_gold_extractors(uuid,integer)'),
  ('public.fn_xbz_enrich_stock(uuid,text,numeric,numeric,boolean,numeric)'),
  ('public.fn_xbz_extract_min_quantity(jsonb)'),
  ('public.fn_xbz_parse_price(text,text)'),
  ('public.fn_xbz_site_collect(integer)'),
  ('public.fn_xbz_site_tick(integer,integer,integer,text)'),
  ('public.fn_xbz_to_silver(uuid)'),
  ('public.fn_enrich_packaging_post_promote(uuid,integer)'),
  ('public.fn_normalize_silver_all()'),
  ('public.fn_process_staged_product(uuid)')
ON CONFLICT (assinatura) DO NOTHING;

ALTER TABLE public.esteira_rpcs_protegidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.esteira_rpcs_protegidas FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.esteira_rpcs_protegidas FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.esteira_rpcs_protegidas TO service_role;

-- Aplica o revoke e devolve a auditoria (quem ficou aberto, quem nem existe).
CREATE OR REPLACE FUNCTION public.fn_lockdown_esteira_rpcs_internas()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r            record;
  v_oid        regprocedure;
  v_fechadas   integer := 0;
  v_ausentes   text[] := '{}';
  v_abertas    text[] := '{}';
BEGIN
  FOR r IN SELECT assinatura FROM public.esteira_rpcs_protegidas ORDER BY assinatura LOOP
    v_oid := to_regprocedure(r.assinatura);
    IF v_oid IS NULL THEN
      v_ausentes := v_ausentes || r.assinatura;
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_oid);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_oid);
    v_fechadas := v_fechadas + 1;
  END LOOP;

  FOR r IN SELECT assinatura FROM public.esteira_rpcs_protegidas ORDER BY assinatura LOOP
    v_oid := to_regprocedure(r.assinatura);
    CONTINUE WHEN v_oid IS NULL;
    IF has_function_privilege('authenticated', v_oid, 'EXECUTE')
       OR has_function_privilege('anon', v_oid, 'EXECUTE')
       OR NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
      v_abertas := v_abertas || r.assinatura;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'fechadas', v_fechadas,
    'ausentes', to_jsonb(v_ausentes),
    'ainda_abertas', to_jsonb(v_abertas)
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.fn_lockdown_esteira_rpcs_internas() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_lockdown_esteira_rpcs_internas() TO service_role;

-- Rede de seguranca: qualquer CREATE/ALTER FUNCTION nessas RPCs reaplica o lockdown,
-- inclusive quando outro agente recriar a funcao em uma migration futura.
CREATE OR REPLACE FUNCTION public.fn_relock_esteira_rpcs_internas()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_event_trigger_ddl_commands() c
      JOIN public.esteira_rpcs_protegidas p
        ON split_part(c.object_identity, '(', 1) = split_part(p.assinatura, '(', 1)
     WHERE c.object_type = 'function'
  ) THEN
    PERFORM public.fn_lockdown_esteira_rpcs_internas();
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.fn_relock_esteira_rpcs_internas() FROM PUBLIC, anon, authenticated;

DROP EVENT TRIGGER IF EXISTS evt_relock_esteira_rpcs_internas;
CREATE EVENT TRIGGER evt_relock_esteira_rpcs_internas
  ON ddl_command_end
  WHEN TAG IN ('CREATE FUNCTION', 'ALTER FUNCTION')
  EXECUTE FUNCTION public.fn_relock_esteira_rpcs_internas();

-- Aplicacao inicial + validacao embutida: a migration falha se sobrou alguma aberta.
DO $val$
DECLARE
  v_res jsonb;
BEGIN
  v_res := public.fn_lockdown_esteira_rpcs_internas();
  RAISE NOTICE 'relock esteira: %', v_res::text;
  IF jsonb_array_length(v_res -> 'ainda_abertas') > 0 THEN
    RAISE EXCEPTION 'Lockdown incompleto, RPCs ainda abertas para anon/authenticated: %',
      v_res -> 'ainda_abertas';
  END IF;
END $val$;

COMMIT;