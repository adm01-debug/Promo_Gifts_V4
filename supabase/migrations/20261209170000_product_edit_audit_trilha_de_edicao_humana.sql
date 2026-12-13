-- Migration: 20261209170000_product_edit_audit_trilha_de_edicao_humana
-- Pacote F3.2 (doc 17, causa de fundo "write_source"). Nasce da branch da PR #4684 (que carrega #4667 e #4671,
-- mesmo gatilho fn_spr_before_write); aplicar DEPOIS da 20261209040000, da 20261209080000 e da 20261209160000.
--
-- Problema: não existe trilha de edição humana de produto (audit_log tem 0 linhas, admin_audit_log não tem recurso de
-- produto, price_history.changed_by é sempre NULL). Sem ela, nenhuma das travas de locked_fields pode ser provada como
-- humana (a #4684 deixou as travas sem fonte automática como "duvidosas").
--
-- (1) public.product_edit_audit: só de inserção. Uma linha por campo alterado: produto, campo, valor antigo, valor novo,
--     auth.uid(), app.write_source e quando. Sem FK (a trilha sobrevive ao produto). Leitura só para admin/dev, por RLS.
--     UPDATE, DELETE e TRUNCATE são recusados por gatilho; ninguém grava direto (só o gatilho de products).
-- (2) fn_products_capture_manual_edits (BEFORE UPDATE em products, mesma lista de origens automáticas da #4684):
--     - origem automática conhecida: não trava e não grava auditoria (como antes);
--     - escrita NÃO automática COM auth.uid() (pessoa logada): trava o campo (como antes) e grava a auditoria,
--       classe 'humana';
--     - escrita NÃO automática SEM auth.uid() (SQL manual, service_role, rotina sem origem): NÃO trava mais; grava a
--       auditoria com classe 'origem_desconhecida'. Antes (20261209160000) toda escrita sem origem automática travava,
--       com ou sem pessoa.
--     A função passa a ser SECURITY DEFINER (precisa gravar na trilha que o usuário não pode escrever), com
--     search_path fixo; não é chamável como função (só como gatilho) e o EXECUTE é revogado de anon/authenticated.
-- (3) Linha de base: as travas que já existem hoje entram na trilha com classe 'baseline' (sem usuário, sem valores),
--     para o invariante 8.6 separar "trava antiga duvidosa" (informativa) de "trava nova sem prova" (FAIL).
--
-- Variantes: product_variants não tem locked_fields (não há trava a provar), por isso não ganham gatilho aqui.
-- Sem DELETE/DROP de dado de produto. Rollback: supabase/rollbacks/20261209170000_rollback.sql

-- ── (1) tabela da trilha ────────────────────────────────────────────────────
-- soft-delete-exempt: trilha de auditoria append-only, com UPDATE/DELETE/TRUNCATE recusados por gatilho e nada apagado nem arquivado
CREATE TABLE IF NOT EXISTS public.product_edit_audit (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id   uuid        NOT NULL,                       -- sem FK de propósito
  campo        text        NOT NULL,
  valor_antigo jsonb,
  valor_novo   jsonb,
  user_id      uuid,                                       -- auth.uid() na hora da escrita
  write_source text,                                       -- app.write_source na hora da escrita
  classe       text        NOT NULL
               CHECK (classe IN ('humana', 'origem_desconhecida', 'baseline')),
  criou_trava  boolean     NOT NULL DEFAULT false,         -- esta edição acrescentou o campo a locked_fields
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_edit_audit_prod_campo ON public.product_edit_audit (product_id, campo);
CREATE INDEX IF NOT EXISTS idx_product_edit_audit_created_at ON public.product_edit_audit (created_at);

COMMENT ON TABLE public.product_edit_audit IS
  'Trilha de edição de produto (só inserção). classe: humana = pessoa logada (auth.uid()); origem_desconhecida = escrita sem pessoa e sem origem automática conhecida (não trava); baseline = trava que já existia na migration 20261209170000 (sem prova). Gravada só pelo gatilho fn_products_capture_manual_edits.';

CREATE OR REPLACE FUNCTION public.fn_product_edit_audit_somente_insercao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION 'product_edit_audit é só de inserção: % recusado', TG_OP USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS trg_pea_so_insercao ON public.product_edit_audit;
CREATE TRIGGER trg_pea_so_insercao BEFORE UPDATE OR DELETE ON public.product_edit_audit
  FOR EACH ROW EXECUTE FUNCTION public.fn_product_edit_audit_somente_insercao();
DROP TRIGGER IF EXISTS trg_pea_sem_truncate ON public.product_edit_audit;
CREATE TRIGGER trg_pea_sem_truncate BEFORE TRUNCATE ON public.product_edit_audit
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_product_edit_audit_somente_insercao();

ALTER TABLE public.product_edit_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_edit_audit FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.product_edit_audit FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.product_edit_audit FROM authenticated;
    GRANT SELECT ON TABLE public.product_edit_audit TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.product_edit_audit FROM service_role;
    GRANT SELECT ON TABLE public.product_edit_audit TO service_role;
  END IF;
END
$grants$;

DROP POLICY IF EXISTS product_edit_audit_select_admin ON public.product_edit_audit;
CREATE POLICY product_edit_audit_select_admin ON public.product_edit_audit
  FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.has_role((SELECT auth.uid()), 'dev'::public.app_role));

-- ── (3) linha de base: travas que já existem hoje (sem prova de edição humana) ─
INSERT INTO public.product_edit_audit (product_id, campo, user_id, write_source, classe)
SELECT p.id, f.campo, NULL, 'baseline_20261209170000', 'baseline'
  FROM public.products p
 CROSS JOIN LATERAL (SELECT DISTINCT x AS campo FROM unnest(p.locked_fields) x) f
 WHERE COALESCE(cardinality(p.locked_fields), 0) > 0;

-- ── (2) gatilho de captura: trava só com pessoa logada; toda escrita não automática vai para a trilha ──
CREATE OR REPLACE FUNCTION public.fn_products_capture_manual_edits()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  -- GUARD (fix_version=2026-12-10_write_source_pela_pilha): origem = app.write_source ou, se vazio, a função automática
  -- mapeada na pilha de chamadas (public.fn_write_source_efetiva, da 20261209160000). Sem isso as rotinas automáticas
  -- (estoque, imagem, derivados), que não chamam set_config, voltariam a travar campo. ANTI-REGRESSÃO: NÃO REMOVER.
  v_src text := public.fn_write_source_efetiva();
  v_src text := NULLIF(btrim(current_setting('app.write_source', true)), '');
  v_uid uuid := auth.uid();
  -- GUARD (fix_version=2026-12-09_write_source_origens): origens automáticas conhecidas. Mesma lista da 20261209160000.
  -- ANTI-REGRESSÃO: NÃO REMOVER.
  v_automaticas CONSTANT text[] := ARRAY[
    'pipeline','pipeline_stock','pipeline_cleanup','reconcile','migration',
    'sync_estoque','sync_imagem','derivado','enriquecimento'
  ];
  v_campos text[] := ARRAY[
    'name','description','short_description','sku','cost_price','sale_price','suggested_price',
    'primary_image_url','images','ncm_code','weight_g','height_cm','width_cm','length_cm',
    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg','box_volume_cm3',
    'box_quantity','box_inner_quantity','brand','packing_type','repacking_type','capacities','capacity_ml',
    'min_quantity','stock_quantity','is_active','warranty_months','ipi_rate','engraving_type','colors',
    'category_id','main_category_id'
  ];
  v_campo text;
  v_old jsonb := to_jsonb(OLD);
  v_new jsonb := to_jsonb(NEW);
  v_criou boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NOT (COALESCE(v_src, 'ui') = ANY (v_automaticas)) THEN
    FOREACH v_campo IN ARRAY v_campos LOOP
      IF (v_old -> v_campo) IS DISTINCT FROM (v_new -> v_campo) THEN
        v_criou := false;
        -- GUARD (fix_version=2026-12-09_trava_so_com_pessoa): só trava com pessoa logada (auth.uid()). Escrita sem
        -- pessoa e sem origem conhecida não trava; fica na trilha como 'origem_desconhecida'. ANTI-REGRESSÃO: NÃO REMOVER.
        IF v_uid IS NOT NULL AND NOT (v_campo = ANY(NEW.locked_fields)) THEN
          NEW.locked_fields := array_append(NEW.locked_fields, v_campo);
          v_criou := true;
        END IF;
        INSERT INTO public.product_edit_audit (product_id, campo, valor_antigo, valor_novo, user_id, write_source, classe, criou_trava)
        VALUES (OLD.id, v_campo, v_old -> v_campo, v_new -> v_campo, v_uid, v_src,
                CASE WHEN v_uid IS NOT NULL THEN 'humana' ELSE 'origem_desconhecida' END, v_criou);
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_products_capture_manual_edits() FROM PUBLIC;
DO $grants2$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_products_capture_manual_edits() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_products_capture_manual_edits() FROM authenticated;
  END IF;
END
$grants2$;

DO $rel$
DECLARE r record;
BEGIN
  FOR r IN SELECT classe, count(*) AS n FROM public.product_edit_audit GROUP BY 1 ORDER BY 1 LOOP
    RAISE NOTICE 'product_edit_audit %: % linhas', r.classe, r.n;
  END LOOP;
END
$rel$;
