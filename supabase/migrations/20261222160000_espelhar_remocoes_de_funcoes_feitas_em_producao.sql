-- Renumerada de 20261209210000 para 20261222160000 em 2026-12-12: a versao 20261209210000 ja pertence a outra
-- migration (colisao de nome que reprovava scripts/check-migration-filename-contract.mjs).
-- Conteudo inalterado, fora este cabecalho e o proprio carimbo de versao.
-- ============================================================================
-- Espelha na cadeia 9 remocoes de funcao que foram feitas em producao fora do
-- fluxo de migration. Em producao este arquivo e NO-OP por desenho: as 9 nao
-- existem la. O ganho e no replay completo (`supabase db reset`, branch de
-- preview, ensaio de restauracao), que hoje nasce com 9 funcoes que o banco
-- canonico nao tem.
--
-- Rollback: nao existe arquivo de rollback para esta migration (antes da renumeracao o cabecalho
-- citava um arquivo 20261209210000_rollback.sql que nunca foi criado). Ela espelha remocoes ja
-- feitas em producao; desfazer exige recriar as funcoes a partir do baseline.
--
-- Mesmo objetivo declarado por 20260513000000_reconcile_orphan_functions_from_prod.sql
-- ("a shadow DB / `supabase db reset` reproduces production exactly") e por
-- 20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql, que espelharam o
-- sentido inverso (producao -> cadeia). Falta va este: cadeia -> producao.
--
-- EVIDENCIA, medida em 09/12/2026 (sem MCP do Gifts: o servidor devolve 403):
--   (a) ausentes em DUAS fontes independentes do banco vivo:
--       - supabase/migrations-snapshot/SCHEMA_LIVE.sql (dump de 08/12 18:10 UTC)
--       - branch `contexto`, docs/contexto/supabase/functions/ (regerada 09/12 19:55 UTC)
--   (b) nao estao em schema `archive`: o schema NAO EXISTE mais no banco
--       (docs/contexto/supabase/schemas.md nao o lista; o dump nao tem um objeto dele),
--       e nenhuma das 9 esta na lista de 465 assinaturas da faxina tier 3b;
--   (c) a cadeia nao as dropa nem as move: `drop function` / `set schema` nao
--       mencionam nenhuma das 9 em nenhuma das 3.199 migrations;
--   (d) as migrations que as criam foram aplicadas E estao byte a byte iguais ao
--       que foi aplicado (sha256 de supabase/baseline/20261122200000_migration_hashes.json:
--       0 divergencias no repositorio inteiro).
--   Conclusao: foram removidas em producao fora da cadeia. A de novidades tem a
--   propria producao como testemunha -- COMMENT em fn_expire_novelties_with_stats:
--   "NOTA: fn_expire_product_novelties foi removida em 2026-06-12 por usar
--    products.created_at em vez de expires_at -- causaria expiracao incorreta de
--    6016 produtos validos".
--
-- SUCESSORA VIVA DE CADA UMA (medida no dump e na branch `contexto`):
--   create_default_print_areas_for_product -> escrevia em public.product_print_areas,
--       tabela que NAO existe em producao (ha included_packaging_print_areas,
--       kit_component_print_areas e print_area_techniques); desenho substituido.
--   create_quote_version       -> increment_quote_version + compare_quote_versions
--                                 (tabela quote_versions viva).
--   fn_apply_asia_properties_to_product -> familia fn_asia_* (16+ funcoes vivas).
--   get_color_filters          -> fn_get_color_swatches_batch, que e a que o app usa
--                                 (`rpc('fn_get_color_swatches_batch')` em src/).
--   li_increment_api_usage     -> ai_usage_events/ai_usage_logs/ai_usage_quotas +
--                                 fn_sync_ai_usage_logs_total_tokens.
--   populate_media_from_products -> fn_resync_product_media.
--   reset_credit_limits        -> reset_mockup_credit_limits.
--   update_media_timestamp     -> gatilho nenhum em producao a dispara; as tabelas
--                                 de midia usam as funcoes de updated_at vivas.
--   fn_expire_product_novelties -> fn_expire_novelties, fn_expire_novelties_with_stats
--                                 e cleanup_expired_novelties, com cron em producao.
--
-- SEGURANCA: dropa UMA funcao so quando nada depende dela (pg_depend). Se um
-- objeto depender (gatilho, policy, view, default), a funcao FICA e sai um aviso:
-- e melhor divergir do que arrastar uma regra de negocio junto. Sem CASCADE.
-- Reaplicar e no-op.
-- ============================================================================

do $$
declare
  alvos text[] := array[
    'create_default_print_areas_for_product',
    'create_quote_version',
    'fn_apply_asia_properties_to_product',
    'fn_expire_product_novelties',
    'get_color_filters',
    'li_increment_api_usage',
    'populate_media_from_products',
    'reset_credit_limits',
    'update_media_timestamp'
  ];
  nome text;
  reg record;
  deps int;
  removidas int := 0;
  preservadas int := 0;
begin
  foreach nome in array alvos loop
    for reg in
      select p.oid,
             p.oid::regprocedure::text as assinatura
      from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname = nome
    loop
      select count(*) into deps
      from pg_depend d
      where d.refobjid = reg.oid
        and d.refclassid = 'pg_proc'::regclass
        and d.deptype <> 'i'
        and d.classid <> 'pg_namespace'::regclass;

      if deps > 0 then
        preservadas := preservadas + 1;
        raise warning 'espelho 20261222160000: % tem % dependente(s) e NAO foi removida', reg.assinatura, deps;
      else
        execute format('drop function %s', reg.assinatura);
        removidas := removidas + 1;
        raise notice 'espelho 20261222160000: removida %', reg.assinatura;
      end if;
    end loop;
  end loop;

  raise notice 'espelho 20261222160000: % removida(s), % preservada(s) por dependencia', removidas, preservadas;
end $$;
