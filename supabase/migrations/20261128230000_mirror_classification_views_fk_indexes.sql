-- Migration: 20261128230000_mirror_classification_views_fk_indexes
-- Espelha no repo o estado REAL das views classification_audit, dos indices trgm
-- de prod_audit e das FKs de supplier_stricker medidas em producao.
--
-- Causa: o Gate E40 (schema-drift-check) reprovou a `main` com 8 objetos fora do
-- replay. Todos existem em migrations desde 20260512 (lote de bootstrap), mas com
-- forma de serializacao diferente da que o banco expoe hoje:
--
--   1. views `classification_audit.v_gaps_acionaveis` e `v_kits_para_revisao`:
--      o bootstrap nao as reproduz identicas (CASE/string_agg e o link_admin).
--   2. indices `prod_audit.idx_catkw_name_trgm` / `idx_pf_name_trgm`: a migration
--      qualifica a opclass como `"extensions"."gin_trgm_ops"`; o catalogo expoe
--      `gin_trgm_ops` (nome curto). O `db diff` trata como indice diferente e
--      emite DROP + CREATE.
--   3. FKs `supplier_stricker.category_mappings_category_id_fkey` e
--      `stg_product_types_mapped_to_category_id_fkey`: criadas no bootstrap como
--      ADD CONSTRAINT direto; em producao entraram por `NOT VALID` + `VALIDATE`
--      (padrao para nao travar a tabela). O dump ve a diferenca.
--
-- Esta migration NAO altera producao: reescreve exatamente o que ja esta la.
-- Idempotente: `create or replace view` e `if not exists` nos indices; as FKs
-- sao recriadas no MESMO estado (NOT VALID + VALIDATE) que o banco ja tem.
--
-- Rollback: supabase/rollbacks/20261128220000_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply (esperado: nenhuma linha de diff):
--   supabase db diff --linked --schema classification_audit,prod_audit,supplier_stricker
create or replace view "classification_audit"."v_gaps_acionaveis" as  SELECT s.product_id,
    p.name AS produto,
    p.sku,
    s.category_id,
    c.full_path_readable AS categoria_sugerida,
    c.level AS nivel,
    s.matches,
    s.tokens_matched,
    s.score,
        CASE
            WHEN (s.matches >= 4) THEN '🟢 altissima'::text
            WHEN (s.matches = 3) THEN '🟢 alta'::text
            WHEN ((s.matches = 2) AND (c.level >= 4)) THEN '🟡 boa (folha especifica)'::text
            WHEN ((s.matches = 2) AND (c.level = 3)) THEN '🟡 media'::text
            ELSE '🔴 baixa'::text
        END AS confianca,
    ( SELECT string_agg(c2.name, ' + '::text) AS string_agg
           FROM (product_category_assignments pca2
             JOIN categories c2 ON ((c2.id = pca2.category_id)))
          WHERE ((pca2.product_id = s.product_id) AND (c2.level >= 2))) AS categorias_atuais
   FROM ((classification_audit.category_suggestions s
     JOIN products p ON ((p.id = s.product_id)))
     JOIN categories c ON ((c.id = s.category_id)))
  WHERE ((NOT s.already_assigned) AND p.is_active);


create or replace view "classification_audit"."v_kits_para_revisao" as  SELECT p.sku,
    p.name AS produto,
    c.full_path_readable AS categoria_sugerida,
    s.matches,
    s.tokens_matched,
    s.score,
    ( SELECT string_agg(c2.name, ' · '::text ORDER BY c2.level) AS string_agg
           FROM (product_category_assignments pca2
             JOIN categories c2 ON ((c2.id = pca2.category_id)))
          WHERE ((pca2.product_id = s.product_id) AND (c2.level >= 2))) AS categorias_atuais,
    ('https://example.com/admin/products/'::text || p.id) AS link_admin
   FROM ((classification_audit.category_suggestions s
     JOIN products p ON ((p.id = s.product_id)))
     JOIN categories c ON ((c.id = s.category_id)))
  WHERE ((NOT s.already_assigned) AND (s.matches >= 3) AND p.is_active AND (p.is_kit OR (p.name ~~* '%KIT%'::text) OR (p.name ~~* '%CONJ%'::text)))
  ORDER BY s.score DESC, p.sku;

-- ---------------------------------------------------------------------------
-- Indices trgm de prod_audit: mesma opclass, nome curto como o catalogo expoe.
-- ---------------------------------------------------------------------------
drop index if exists "prod_audit"."idx_catkw_name_trgm";
drop index if exists "prod_audit"."idx_pf_name_trgm";

CREATE INDEX idx_catkw_name_trgm ON prod_audit.category_keywords USING gin (name_normalized gin_trgm_ops);
CREATE INDEX idx_pf_name_trgm ON prod_audit.product_features USING gin (name_normalized gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- FKs de supplier_stricker: recriadas no padrao NOT VALID + VALIDATE.
-- ---------------------------------------------------------------------------
alter table "supplier_stricker"."category_mappings" drop constraint if exists "category_mappings_category_id_fkey";
alter table "supplier_stricker"."stg_product_types" drop constraint if exists "stg_product_types_mapped_to_category_id_fkey";

alter table "supplier_stricker"."category_mappings" add constraint "category_mappings_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) not valid;
alter table "supplier_stricker"."category_mappings" validate constraint "category_mappings_category_id_fkey";

alter table "supplier_stricker"."stg_product_types" add constraint "stg_product_types_mapped_to_category_id_fkey" FOREIGN KEY (mapped_to_category_id) REFERENCES categories(id) not valid;
alter table "supplier_stricker"."stg_product_types" validate constraint "stg_product_types_mapped_to_category_id_fkey";