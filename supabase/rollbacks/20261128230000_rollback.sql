-- Rollback: 20261128230000_mirror_classification_views_fk_indexes
-- Reverte o espelho. ATENCAO: esta migration NAO alterou producao (espelha o
-- estado vigente). Rodar este rollback num banco que ja tinha os objetos NA
-- forma anterior e o que restaura a divergencia do Gate E40.
--
-- Uso previsto: so se a migration for aplicada por engano num banco onde os
-- objetos ainda estao na forma do bootstrap de 20260512.
--
-- approved-by: adm01-debug

-- FKs: volta ao padrao do bootstrap (constraint direta, sem NOT VALID).
alter table "supplier_stricker"."category_mappings" drop constraint if exists "category_mappings_category_id_fkey";
alter table "supplier_stricker"."stg_product_types" drop constraint if exists "stg_product_types_mapped_to_category_id_fkey";

alter table "supplier_stricker"."category_mappings"
  add constraint "category_mappings_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id");

alter table "supplier_stricker"."stg_product_types"
  add constraint "stg_product_types_mapped_to_category_id_fkey"
  FOREIGN KEY ("mapped_to_category_id") REFERENCES "public"."categories"("id");

-- Indices: volta a opclass qualificada como no bootstrap.
drop index if exists "prod_audit"."idx_catkw_name_trgm";
drop index if exists "prod_audit"."idx_pf_name_trgm";

CREATE INDEX "idx_catkw_name_trgm" ON "prod_audit"."category_keywords" USING "gin" ("name_normalized" "extensions"."gin_trgm_ops");
CREATE INDEX "idx_pf_name_trgm" ON "prod_audit"."product_features" USING "gin" ("name_normalized" "extensions"."gin_trgm_ops");

-- Views: permanecem; o rollback nao reconstroi a definicao antiga do bootstrap
-- porque ela nunca foi versionada de forma fiel. Recriar as views com a
-- definicao de 20260512000000 se for necessario voltar atras:
--   supabase/migrations/20260512000000_bootstrap_missing_application_schemas.sql
