# Anexo bruto — Banco de dados, migrations e RLS — parte 4 de 4

[Voltar ao índice](../README.md) · 751 linhas no domínio, uma por item de cada fonte, sem agrupamento.

Partes: [1](banco-migrations-rls.md) · [2](banco-migrations-rls-parte-2.md) · [3](banco-migrations-rls-parte-3.md) · [4](banco-migrations-rls-parte-4.md)

| Fonte | ID | Item | Status | Sev | Origem | O que foi planejado | Evidência | O que falta | Verificado em |
|---|---|---|---|---|---|---|---|---|---|
| w3-varredura-backend-ui | W3VBU-03 | Funcoes 'de convencao de trigger' nao estao ligadas a nenhum trigger (codigo morto no banco) | Órfão | P2 | docs/estado/15_VARREDURA_BACKEND_UI.md:39-44 | As 16 funcoes restantes sao automacao interna (trigger/helper) que por definicao nao precisa de tela | SELECT em pg_proc/pg_trigger: as 15 funcoes nao-IA da lista (fn_update_product_search_vector, fn_trigger_variant_price, fn_sync_vss_to_variant, fn_auto_classify_packing, fn_inherit_techniques_from_material, fn_trigger_auto_sync_dimensions, fn_cor_generate_slug, fn_cor_updated_at, fn_silver_set_updated_at, fn_hex_to_rgb etc.) tem trg=false, sem referencia em outras funcoes (prosrc) nem policies; grep -rlw em src/supabase/functions/scripts vazio. products usa trg_products_search_vector -> products_search_vector_update. acquire_ai_quota e usada em supabase/functions/_shared/ai-usage.ts:97, mockup-assistant e word-magic. | Decidir: religar via migration ou dropar as funcoes mortas; corrigir o doc (nao sao 'automacao interna', sao funcoes desligadas) | 5ac27db (2026-11-20), não revalidado no main atual |
