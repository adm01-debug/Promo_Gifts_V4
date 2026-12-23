-- Migration: 20261225210000_medidas_longas_nao_travam_o_kit
-- Rollback: supabase/rollbacks/20261225210000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, somente leitura):
--   7 kits ativos da SOMARCAS (KT-90002, KT-90002-BCO, KT-90404, KT-90432, KT-90600, KT-90604, KT-90618)
--   falham em toda rodada do pipeline desde 11/12 com "value too long for type character varying(200)".
--   A lista de medidas das pecas tem de 203 a 222 caracteres e products.combined_sizes aceita 200; a falha
--   desfaz a promocao do produto inteiro, e nao so desse campo.
--   products.dimensions_display aceita 255 e guarda a lista inteira.
--
-- O QUE MUDA
--   Acima de 200 caracteres, combined_sizes recebe as pecas completas que cabem (corta no ultimo ";");
--   a lista inteira continua em dimensions_display. Ate 200 caracteres nada muda.
--   1. fn_promote_padronizacao: so a linha de combined_sizes.
--   2. fn_sync_dimensions_display: o espelho entre os dois campos passa a respeitar o mesmo limite em
--      products, e o texto encurtado nao volta por cima da lista inteira. Em produtos_padronizacao (sem
--      limite) o espelho continua igual.
--   A coluna nao foi ampliada porque v_products_public depende dela e teria de ser recriada.
--   Nenhum dado e alterado aqui: a proxima rodada do medallion-promote-tick promove os 7 kits.

DO $mig$
DECLARE
  v_def  text;
  c_de   constant text := 'ELSE COALESCE(s.combined_sizes,     p.combined_sizes)     END,';
  c_para constant text := 'ELSE COALESCE(CASE WHEN length(s.combined_sizes) > 200 THEN regexp_replace(left(s.combined_sizes, 200), ''\s*;[^;]*$'', '''') ELSE s.combined_sizes END, p.combined_sizes) END,';
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.fn_promote_padronizacao(uuid)'::regprocedure) <> 'fbfdb235eb2b9a0bd1ef731c188301db' THEN
    RAISE EXCEPTION 'deriva: fn_promote_padronizacao(uuid) vivo difere do esperado';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.fn_sync_dimensions_display()'::regprocedure) <> 'ce6e413ad12b645a9d6cbf644c959aa8' THEN
    RAISE EXCEPTION 'deriva: fn_sync_dimensions_display() vivo difere do esperado';
  END IF;

  v_def := pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure);
  IF length(v_def) - length(replace(v_def, c_de, '')) <> length(c_de) THEN
    RAISE EXCEPTION 'fn_promote_padronizacao: trecho de combined_sizes nao encontrado exatamente uma vez';
  END IF;
  EXECUTE replace(v_def, c_de, c_para);
END
$mig$;

CREATE OR REPLACE FUNCTION public.fn_sync_dimensions_display()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
    v_curto text := NEW.dimensions_display;
BEGIN
    -- products.combined_sizes aceita 200 caracteres: guarda as pecas completas que cabem
    IF TG_TABLE_NAME = 'products' AND length(v_curto) > 200 THEN
        v_curto := regexp_replace(left(v_curto, 200), '\s*;[^;]*$', '');
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Se dimensions_display foi atualizado → espelhar em combined_sizes
        IF NEW.dimensions_display IS DISTINCT FROM OLD.dimensions_display THEN
            NEW.combined_sizes := v_curto;
        -- Se combined_sizes foi atualizado → espelhar em dimensions_display, menos quando ele ja e o
        -- proprio dimensions_display encurtado
        ELSIF NEW.combined_sizes IS DISTINCT FROM OLD.combined_sizes
          AND NEW.combined_sizes IS DISTINCT FROM v_curto THEN
            NEW.dimensions_display := NEW.combined_sizes;
        END IF;
    -- INSERT: garantir que ambos estejam alinhados
    ELSIF TG_OP = 'INSERT' THEN
        IF NEW.dimensions_display IS NOT NULL AND NEW.combined_sizes IS NULL THEN
            NEW.combined_sizes := v_curto;
        ELSIF NEW.combined_sizes IS NOT NULL AND NEW.dimensions_display IS NULL THEN
            NEW.dimensions_display := NEW.combined_sizes;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;
