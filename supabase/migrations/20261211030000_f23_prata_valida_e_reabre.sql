-- Migration: 20261211030000_f23_prata_valida_e_reabre
-- Rollback: supabase/rollbacks/20261211030000_rollback.sql
-- Depende de: 20261209070000 (fn_product_publication_missing, a regra do portão de publicação) e
-- 20261209140000 (categoria_id/tecnica_codigo/material_type_ids na Prata). Não redefine nenhuma função da esteira.
--
-- F2.3 (BSG, doc 17 D4 e doc 19): "status da Prata com validação; enriquecimento reabre a promoção".
--
-- Causa (medida na cópia restore_bsg1312c, 13/12/2026):
--  - 8.422 de 8.422 Pratas estão 'promoted' e validation_errors está vazio em todas: o status não segura nada.
--  - As 6 rotinas que enriquecem a Prata depois da promoção (fn_asia_enrich_parent, fn_enrich_padronizacao,
--    fn_spot_silver_enrich, fn_spot_fix_materials, fn_spot_variant_repl_enrich, fn_xbz_propagate_site_to_silver)
--    e a escolha humana de categoria/técnica/material na Prata não tocam em status. A promoção só olha
--    status = 'standardized' (fn_promote_supplier, cron medallion-promote-tick, a cada 30 min), então a mudança
--    fica parada na Prata e nunca chega ao Ouro. 7.899 Pratas têm updated_at > promoted_at.
--
-- Desenho (mínimo, sem mexer em função existente):
--  1. Reabertura = voltar a Prata de 'promoted' para 'standardized'. É o caminho que a esteira JÁ usa para
--     promover (fn_standardize_raw também reabre assim quando o Bronze muda): o cron pega, fn_promote_padronizacao
--     copia para o Ouro respeitando products.locked_fields e a própria promoção devolve o status a 'promoted'.
--     O "marcador" é o próprio status; não há coluna nova nem rotina de limpeza.
--  2. Gatilho BEFORE UPDATE (nome com "zz" para rodar depois dos gatilhos que enriquecem a linha, como
--     trg_xbz_enrich_from_site). BEFORE e não AFTER porque troca NEW.status na mesma gravação: nenhum segundo
--     UPDATE, nenhuma recursão. Só reabre quando OLD e NEW são 'promoted' E algum campo que a promoção copia para o
--     Ouro mudou de verdade (IS DISTINCT FROM). Não reabre por updated_at, status, promoted_at, standardized_at,
--     validation_errors, raw_id nem pelos campos de decisão (*_origem, *_decidida_em).
--  3. Sem laço, por construção: a promoção só roda com OLD.status = 'standardized' (a decisora de categoria/técnica/
--     material e o UPDATE final dela passam com OLD <> 'promoted'), então o gatilho nunca reabre por causa dela. Não usa
--     pg_trigger_depth(): a Prata é atualizada de dentro de outros gatilhos e de funções SECURITY DEFINER, e uma trava por
--     profundidade perderia reaberturas legítimas.
--  4. Fora da comparação de propósito: stock_quantity e is_stockout (estoque tem caminho próprio até o Ouro e muda a cada
--     sincronização; reabrir por estoque promoveria milhares de produtos a cada rodada; estoque nunca é critério) e os
--     campos que a promoção NÃO copia (tags, materials jsonb, meta_keywords, is_new, selos do fornecedor etc.).
--  5. Válvula para cargas em massa: SET LOCAL app.f23_nao_reabrir = 'on' desliga só a reabertura (a validação segue).
--     Sem a válvula, um backfill que muda a Prata reabre as linhas e a promoção normal as leva ao Ouro, 300 por
--     fornecedor por rodada.
--  6. Validação = fn_f23_prata_faltas(linha): só regras que já existem. sem nome (o padronizador já rejeita por
--     "name_ausente"); sem imagem e sem preço (fn_product_publication_missing, o portão da 20261209070000; preço = custo
--     ou preço sugerido > 0); sem categoria Promo final (nula ou "Outros", a fila "Categoria a revisar" do doc 17 §7);
--     sem variante (hoje 0 produtos ativos no Ouro sem variante). Só REGISTRA em validation_errors (jsonb, mesmo
--     formato {field,error} do padronizador, mais "nivel": portao | revisar). Nunca bloqueia, nunca muda status, e uma
--     falha da própria validação é engolida com WARNING (não derruba a gravação da Prata).
--  7. A validação roda dentro do gatilho para Prata 'promoted' (ou reaberta) quando nome, imagem, preço, categoria ou
--     vínculo mudam, e em lote pela fn_f23_validar_prata_lote (executada uma vez no fim desta migration: só grava
--     validation_errors, sem mudar status e sem mexer em updated_at).
--
-- Fora do escopo (anotado, não consertado aqui): produtos_padronizacao_variantes (variante enriquecida depois da
-- promoção) não tem gatilho; o Ouro é atualizado só pelo caminho normal de promoção; a lista de campos abaixo precisa
-- acompanhar fn_promote_padronizacao se ela passar a copiar colunas novas da Prata.
--
-- Nada é apagado. Nenhuma Prata é marcada para repromoção por esta migration (o gatilho vale daqui para frente).

-- 1. Faltas objetivas de uma linha da Prata (lê a linha; não grava nada).
CREATE OR REPLACE FUNCTION public.fn_f23_prata_faltas(p public.produtos_padronizacao)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT NULLIF(COALESCE(jsonb_agg(e.item ORDER BY e.ord), '[]'::jsonb), '[]'::jsonb)
  FROM (
    SELECT 1 AS ord,
           jsonb_build_object('field', 'name', 'error', 'name_ausente: Prata sem nome', 'nivel', 'revisar') AS item
     WHERE COALESCE(btrim(p.name), '') = ''
    UNION ALL
    SELECT 2, jsonb_build_object('field', 'primary_image_url', 'error', 'sem_imagem', 'nivel', 'portao')
     WHERE 'sem_imagem' = ANY (public.fn_product_publication_missing(
             p.product_id, p.primary_image_url, p.images, p.suggested_price, p.cost_price))
    UNION ALL
    SELECT 3, jsonb_build_object('field', 'cost_price', 'error', 'sem_preco', 'nivel', 'portao')
     WHERE 'sem_preco' = ANY (public.fn_product_publication_missing(
             p.product_id, p.primary_image_url, p.images, p.suggested_price, p.cost_price))
    UNION ALL
    SELECT 4, jsonb_build_object('field', 'categoria_id', 'error', 'sem_categoria_final', 'nivel', 'revisar')
     WHERE p.categoria_id IS NULL OR p.categoria_id = 'c0000000-0000-0000-0000-000000000000'::uuid
    UNION ALL
    SELECT 5, jsonb_build_object('field', 'variantes', 'error', 'sem_variante', 'nivel', 'revisar')
     WHERE NOT EXISTS (
             SELECT 1 FROM public.produtos_padronizacao_variantes v
              WHERE v.supplier_id = p.supplier_id AND v.parent_reference = p.supplier_reference)
  ) e;
$$;

COMMENT ON FUNCTION public.fn_f23_prata_faltas(public.produtos_padronizacao) IS
  'F2.3 (20261211030000): faltas objetivas de uma linha da Prata, como jsonb [{field,error,nivel}] ou NULL quando não falta nada. Só leitura; só critérios que já são regra (portão de publicação, categoria final, variante).';

-- 2. Registra as faltas de UMA Prata em validation_errors (não muda status, não mexe em updated_at).
CREATE OR REPLACE FUNCTION public.fn_f23_validar_prata(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  r public.produtos_padronizacao%ROWTYPE;
  v_faltas jsonb;
BEGIN
  SELECT * INTO r FROM public.produtos_padronizacao WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'padronizacao_nao_encontrada', 'id', p_id);
  END IF;
  v_faltas := public.fn_f23_prata_faltas(r);
  IF r.validation_errors IS DISTINCT FROM v_faltas THEN
    PERFORM set_config('app.f23_validando', 'on', true);
    UPDATE public.produtos_padronizacao SET validation_errors = v_faltas WHERE id = p_id;
    PERFORM set_config('app.f23_validando', '', true);
  END IF;
  RETURN jsonb_build_object('success', true, 'id', p_id, 'faltas', COALESCE(v_faltas, '[]'::jsonb));
END
$$;

COMMENT ON FUNCTION public.fn_f23_validar_prata(uuid) IS
  'F2.3 (20261211030000): grava em validation_errors as faltas objetivas da Prata. Só registra: não muda status nem updated_at.';

-- 3. Mesma coisa em lote, para as Pratas promovidas (só grava onde o resultado mudou).
CREATE OR REPLACE FUNCTION public.fn_f23_validar_prata_lote(p_limit integer DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_exam bigint;
  v_grav bigint;
BEGIN
  SELECT count(*) INTO v_exam FROM public.produtos_padronizacao WHERE status = 'promoted';
  PERFORM set_config('app.f23_validando', 'on', true);
  WITH calc AS (
    SELECT pp.id, public.fn_f23_prata_faltas(pp) AS faltas
      FROM public.produtos_padronizacao pp
     WHERE pp.status = 'promoted'
  ), alvo AS (
    SELECT c.id, c.faltas
      FROM calc c
      JOIN public.produtos_padronizacao pp ON pp.id = c.id
     WHERE pp.validation_errors IS DISTINCT FROM c.faltas
     ORDER BY c.id
     LIMIT p_limit
  )
  UPDATE public.produtos_padronizacao pp
     SET validation_errors = a.faltas
    FROM alvo a
   WHERE pp.id = a.id;
  GET DIAGNOSTICS v_grav = ROW_COUNT;
  PERFORM set_config('app.f23_validando', '', true);
  RETURN jsonb_build_object('success', true, 'examinadas', v_exam, 'gravadas', v_grav);
END
$$;

COMMENT ON FUNCTION public.fn_f23_validar_prata_lote(integer) IS
  'F2.3 (20261211030000): valida em lote as Pratas promovidas (p_limit opcional). Só grava validation_errors onde mudou; não muda status nem updated_at.';

-- 4. Gatilho: valida e reabre.
CREATE OR REPLACE FUNCTION public.fn_f23_prata_valida_e_reabre()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_reabre boolean := false;
  v_valida boolean := false;
BEGIN
  -- Gravação feita só para registrar a validação: nada mais mudou, então o carimbo de hora não anda.
  IF COALESCE(current_setting('app.f23_validando', true), '') = 'on' THEN
    NEW.updated_at := OLD.updated_at;
    RETURN NEW;
  END IF;

  -- Reabertura: Prata promovida cujo conteúdo que o Ouro consome mudou. A promoção em si passa com
  -- OLD.status = 'standardized' e nunca cai aqui.
  IF OLD.status = 'promoted' AND NEW.status = 'promoted'
     AND COALESCE(current_setting('app.f23_nao_reabrir', true), '') <> 'on'
     AND (
       -- campos que fn_promote_padronizacao copia da Prata para products (estoque fica de fora de propósito)
       (OLD.name, OLD.description, OLD.short_description, OLD.cost_price, OLD.suggested_price, OLD.min_quantity,
        OLD.primary_image_url, OLD.images, OLD.ncm_code, OLD.weight_g, OLD.height_cm, OLD.width_cm, OLD.length_cm,
        OLD.circumference_cm, OLD.diameter_cm, OLD.dimensions_display, OLD.box_length_cm, OLD.box_width_cm,
        OLD.box_height_cm, OLD.box_weight_kg, OLD.box_volume_cm3, OLD.box_quantity, OLD.box_inner_quantity,
        OLD.brand, OLD.packing_type, OLD.repacking_type, OLD.capacities, OLD.capacity_ml, OLD.ipi_rate,
        OLD.engraving_type, OLD.colors, OLD.combined_sizes, OLD.box_image, OLD.is_textil)
       IS DISTINCT FROM
       (NEW.name, NEW.description, NEW.short_description, NEW.cost_price, NEW.suggested_price, NEW.min_quantity,
        NEW.primary_image_url, NEW.images, NEW.ncm_code, NEW.weight_g, NEW.height_cm, NEW.width_cm, NEW.length_cm,
        NEW.circumference_cm, NEW.diameter_cm, NEW.dimensions_display, NEW.box_length_cm, NEW.box_width_cm,
        NEW.box_height_cm, NEW.box_weight_kg, NEW.box_volume_cm3, NEW.box_quantity, NEW.box_inner_quantity,
        NEW.brand, NEW.packing_type, NEW.repacking_type, NEW.capacities, NEW.capacity_ml, NEW.ipi_rate,
        NEW.engraving_type, NEW.colors, NEW.combined_sizes, NEW.box_image, NEW.is_textil)
       -- decisões da Prata que a promoção copia (a origem/data da decisão não conta)
       OR (OLD.categoria_id, OLD.tecnica_codigo, OLD.material_type_ids)
          IS DISTINCT FROM (NEW.categoria_id, NEW.tecnica_codigo, NEW.material_type_ids)
     )
  THEN
    NEW.status := 'standardized';
    NEW.standardized_at := now();
    v_reabre := true;
  END IF;

  -- Validação (só registra): Prata promovida ou recém-reaberta, quando algo que ela mede mudou.
  IF v_reabre THEN
    v_valida := true;
  ELSIF NEW.status = 'promoted' THEN
    v_valida := OLD.status IS DISTINCT FROM 'promoted'
      OR (OLD.name, OLD.primary_image_url, OLD.images, OLD.cost_price, OLD.suggested_price, OLD.categoria_id, OLD.product_id)
         IS DISTINCT FROM
         (NEW.name, NEW.primary_image_url, NEW.images, NEW.cost_price, NEW.suggested_price, NEW.categoria_id, NEW.product_id);
  END IF;

  IF v_valida THEN
    BEGIN
      NEW.validation_errors := public.fn_f23_prata_faltas(NEW);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'F2.3: validação da Prata % falhou e foi ignorada: %', NEW.id, SQLERRM;
    END;
  END IF;

  RETURN NEW;
END
$$;

COMMENT ON FUNCTION public.fn_f23_prata_valida_e_reabre() IS
  'F2.3 (20261211030000): BEFORE UPDATE em produtos_padronizacao. Prata promovida com campo de conteúdo alterado volta a standardized (a promoção normal leva ao Ouro e devolve promoted); registra faltas em validation_errors. Nunca bloqueia a gravação.';

DROP TRIGGER IF EXISTS trg_zz_pad_f23_valida_e_reabre ON public.produtos_padronizacao;
CREATE TRIGGER trg_zz_pad_f23_valida_e_reabre
  BEFORE UPDATE ON public.produtos_padronizacao
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_f23_prata_valida_e_reabre();

-- 5. Permissões: rotinas internas da esteira. Nenhuma tabela nova (sem RLS/policy novas).
REVOKE ALL ON FUNCTION public.fn_f23_prata_faltas(public.produtos_padronizacao) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_f23_validar_prata(uuid)                         FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_f23_validar_prata_lote(integer)                 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_f23_prata_valida_e_reabre()                     FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_f23_prata_faltas(public.produtos_padronizacao) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_f23_validar_prata(uuid)                         TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_f23_validar_prata_lote(integer)                 TO service_role;

-- 6. Uma passada de validação nas Pratas existentes: só grava validation_errors (status e updated_at ficam como estão).
SELECT public.fn_f23_validar_prata_lote();
