-- Rollback: 20261013180500_incidente_2026_10_13_drop_tabelas_backup_vencidas.sql
--
-- ESTE ARQUIVO NÃO REVERTE NADA, E RECUSA EXECUTAR DE PROPÓSITO.
--
-- A migration faz `DROP TABLE` em 14 tabelas. Dado apagado por DROP não volta
-- com SQL: volta com restauração de ponto no tempo (PITR). Um rollback com
-- `CREATE TABLE` vazio faria o gate de rollback passar e deixaria a impressão
-- falsa de que a reversão existe — foi exatamente esse vício (rollbacks de
-- carimbo em 85 migrations) que fez a PR #2984 ser fechada sem merge em
-- 2026-09-17. Então aqui o arquivo existe, carrega o procedimento REAL de
-- reversão, e aborta se alguém rodar achando que está revertendo.
--
-- ─── Estado medido em produção (doufsxqlfjyuvxuezpln) em 2026-12-02 ─────────
-- As 14 tabelas existiam, somavam ~18,6 MB e ~113 mil linhas, com 0 chaves
-- estrangeiras apontando para elas (pg_constraint) e 0 views dependentes
-- (pg_depend/pg_rewrite). Contagens para conferir uma restauração:
--
--   backup_produto_ramo_atividade_20260625 ....... 63.626 linhas .. 7.264 kB
--   _archive_product_seo_20260626 .................. 6.610 linhas .. 4.872 kB
--   _archive_supplier_price_tiers_20260626 ........ 31.157 linhas .. 4.192 kB
--   _bkp_kcvs_pre_normalize_20260624 ............... 4.058 linhas .... 904 kB
--   _archive_product_ai_20260626 ................... 6.610 linhas .... 904 kB
--   _bkp_kit_dims_20260619 ........................... 962 linhas .... 184 kB
--   _bkp_kit_color_from_name_20260624 ................ 446 linhas .... 104 kB
--   _bkp_kit_pkg_material_20260624 ................... 292 linhas ..... 64 kB
--   _bkp_orphan_active_variants_20260619 .............. 53 linhas ..... 40 kB
--   _bkp_kit_packing_type_20260624 ................... 146 linhas ..... 40 kB
--   cnpj_backfill_audit ................................ 8 linhas ..... 32 kB
--   eco_backfill_log_20260625 ......................... 22 linhas ..... 32 kB
--   eco_date_reconcile_log_20260626 .................... 2 linhas ..... 32 kB
--   material_reconcile_log_20260626 .................... 1 linha ...... 32 kB
--
-- O DDL coluna a coluna de cada uma está em
-- docs/incidente-2026-10-13/AGENTE3_INTEGRIDADE_STORAGE.md.
--
-- ─── Procedimento de reversão (fazer, não rodar este arquivo) ───────────────
-- 1. No painel do Supabase do projeto doufsxqlfjyuvxuezpln: Database →
--    Backups → Point in Time Recovery. Escolher um instante ANTERIOR ao
--    `db-apply-migration.yml` que aplicou a 20261013180500 (a hora exata fica
--    no recibo dela em supabase/MIGRATIONS_SYNC_LOG.md).
-- 2. Restaurar para um projeto NOVO, nunca sobre o de produção: restaurar em
--    cima levaria todo o banco de volta no tempo e perderia tudo que foi
--    gravado depois (orçamentos, pedidos, estoque).
-- 3. No projeto restaurado, exportar só as tabelas necessárias
--    (`pg_dump -t public.<tabela>` ou COPY ... TO) e conferir as contagens
--    contra a tabela acima.
-- 4. Importar no projeto de produção com nome de arquivo
--    (`<tabela>_restaurada_<data>`), conferir, e só então renomear se for o
--    caso. Tudo isso por migration, pela REGRA #8.
-- 5. Apagar o projeto temporário.
--
-- Se o PITR já não cobrir a data (a janela de retenção depende do plano),
-- não há reversão: o dado foi perdido. Essa é a informação honesta.

DO $rollback_nao_automatico$
BEGIN
  RAISE EXCEPTION
    E'Este rollback NAO e automatico e nao reverteu nada.\n'
    'A 20261013180500 faz DROP TABLE em 14 tabelas; dado apagado por DROP so volta por '
    'Point in Time Recovery, nao por SQL.\n'
    'O procedimento esta no cabecalho deste arquivo '
    '(supabase/rollbacks/20261013180500_rollback.sql), com as contagens de linha para conferir '
    'a restauracao, e o DDL coluna a coluna em '
    'docs/incidente-2026-10-13/AGENTE3_INTEGRIDADE_STORAGE.md.\n'
    'Nada foi alterado por esta execucao.'
    USING ERRCODE = 'raise_exception';
END;
$rollback_nao_automatico$;
