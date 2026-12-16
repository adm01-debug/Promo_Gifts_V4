-- Migration: 20261225150000_estoque_xbz_volta_a_ler_o_catalogo
-- Rollback: supabase/rollbacks/20261225150000_rollback.sql
--
-- CAUSA (medida em producao e nas duas APIs da XBZ, 15/12/2026, somente leitura):
--   fn_xbz_stock_fast_sync_v3 (cron xbz-stock-sync, de hora em hora) le stock_data.Quantity. Nada grava esse
--   campo desde 10/06/2026 (max(stock_synced_at) da XBZ). Quem chega todo dia, pelo catalogo, e
--   raw_data.QuantidadeDisponivel. A 20261220100000 tratou esse campo como residuo; e o contrario:
--     SKU             API catalogo hoje   portal hoje   raw_data    stock_data (junho) = Ouro
--     12187-AZE/PRA        618.557         646.968+     618.557            1
--     00708-VM             427.196         427.196+     427.196       41.921
--     14182-MAR/PRA            698             -            698            0
--   Nas 12.087 variantes vistas na ultima semana: 10.251 divergem, 566 estao zeradas com estoque no fornecedor
--   e 880 aparecem com estoque e estao zeradas no fornecedor.
--
-- CORRECAO: passo 0 na funcao. Antes de ler, traz o numero do catalogo para stock_data.Quantity e carimba
--   stock_synced_at. Os passos 1 a 4 e fn_standardize_variant ja leem esse campo e nao mudam.
--   So entra numero JSON; ausente, null ou texto fica de fora (nunca zera por falta de dado). Negativo vira 0.
--   So linha vista nos ultimos 7 dias: SKU fora do catalogo fica como esta. Ate 4.000 linhas por rodada: a
--   divergencia acumulada escoa em cerca de 3 horas.
--
-- Nao muda assinatura, grants, search_path nem cron. Nao desativa produto.

DO $mig$
DECLARE
  v_def text;
  v_alvo constant text := E'  -- PASSO 1: Bronze (stock_data.Quantity) -> Prata (produtos_padronizacao_variantes).\n';
  v_novo constant text :=
$p0$  -- PASSO 0: o numero vivo do fornecedor e raw_data.QuantidadeDisponivel (catalogo diario). Traz para
  -- stock_data.Quantity, que os passos seguintes leem. So numero JSON e so linha vista nos ultimos 7 dias.
  -- Ate 4.000 linhas por rodada (cron de hora em hora), para a primeira carga nao estourar o tempo limite.
  UPDATE public.supplier_products_raw spr
     SET stock_data      = COALESCE(spr.stock_data, '{}'::jsonb) || jsonb_build_object('Quantity', n.qty),
         stock_synced_at = now()
    FROM (
      SELECT x.id, x.qty
        FROM (
          SELECT r.id, r.stock_data->'Quantity' AS gravado,
                 LEAST(GREATEST(round((r.raw_data->>'QuantidadeDisponivel')::numeric), 0), 2000000000)::bigint AS qty
            FROM public.supplier_products_raw r
           WHERE r.supplier_id = p_supplier_id
             AND jsonb_typeof(r.raw_data->'QuantidadeDisponivel') = 'number'
             AND r.updated_at > now() - interval '7 days'
        ) x
       WHERE x.gravado IS DISTINCT FROM to_jsonb(x.qty)
       ORDER BY x.id
       LIMIT 4000
    ) n
   WHERE spr.id = n.id;

$p0$;
BEGIN
  v_def := pg_get_functiondef('public.fn_xbz_stock_fast_sync_v3(uuid)'::regprocedure);
  IF md5(v_def) <> '17cbe13b24aa71fdabb8d000739e9842' THEN
    RAISE EXCEPTION 'deriva: fn_xbz_stock_fast_sync_v3(uuid) vivo tem md5 % (esperado 17cbe13b24aa71fdabb8d000739e9842)', md5(v_def);
  END IF;
  IF length(v_def) - length(replace(v_def, v_alvo, '')) <> length(v_alvo) THEN
    RAISE EXCEPTION 'marcador do PASSO 1 nao encontrado exatamente uma vez';
  END IF;
  EXECUTE replace(v_def, v_alvo, v_novo || v_alvo);
END
$mig$;
