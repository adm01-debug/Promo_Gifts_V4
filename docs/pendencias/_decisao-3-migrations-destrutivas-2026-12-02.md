# As 3 migrations destrutivas da leva #2984 — decisão medida (2026-12-02)

A PR #2984 (fechada sem merge em 2026-09-17) tentou dar compliance de rollback a 85 migrations.
Dela, 5 versões estavam genuinamente pendentes e travadas por dois gates. Duas eram seguras e foram
destravadas em **#4395**. As outras três são destrutivas e ficaram de fora de propósito, porque
merecem decisão, não carimbo.

Este documento é essa decisão, com o número que a sustenta. Tudo medido em
`doufsxqlfjyuvxuezpln` (produção, somente leitura) em 2026-12-02, e o que precisou de plano de
execução foi provado numa réplica PostgreSQL 16.15.

---

## 1. `20261022100010` — wrapper de `auth.uid()` em 50 policies → **OBSOLETA, não aplicar**

**O que ela faria:** 50 `ALTER POLICY` em 24 tabelas, trocando `auth.uid()` por `(SELECT auth.uid())`
para o Postgres avaliar a função uma vez por query em vez de uma vez por linha.

**Por que não serve mais:** o problema que ela ataca não existe mais em produção.

```sql
select count(*) filter (where ... ~ '[^(]auth\.uid\(\)' and ... !~ 'SELECT auth\.uid\(\)')
  as possivel_bare, ... from pg_policies where schemaname='public';
-- possivel_bare = 0 · com_auth_uid = 610 · forma_dupla = 476 · total_policies = 1005
```

**Zero** policies têm `auth.uid()` cru fora de um `SELECT`. As 610 que usam a função já a têm dentro
de um subselect — 476 na forma "dupla" `( SELECT ( SELECT auth.uid() AS uid) AS uid)`.

**E a forma dupla já tem o ganho**, provado com `EXPLAIN` em réplica PostgreSQL 16.15, mesma tabela
com 20 mil linhas e RLS ligada, só mudando a policy:

| policy | plano |
|---|---|
| `using (owner = auth.uid())` | `Filter: (t_rls.owner = (NULLIF(current_setting('request.jwt.claim.sub', true), ''))::uuid)` — a função entra no filtro, avaliada **por linha** |
| `using (owner = (select (select auth.uid())))` | `InitPlan 1`, `InitPlan 2` e `Filter: (t_rls.owner = $1)` — avaliada **uma vez por query** |

Ou seja: aplicar a migration faria 50 `ALTER POLICY` em produção para **zero ganho medível**, com
risco de regressão em 24 tabelas. O trabalho do agente que a escreveu não foi perdido — ele foi
**resolvido por outro caminho**, provavelmente pelas migrations que normalizaram as policies desde
outubro.

**Decisão: não aplicar.** Fica registrada como obsoleta no `MIGRATIONS_SYNC_LOG.md`.

---

## 2. `20261022100011` — DROP de 20 índices "não usados" → **NÃO APLICAR como está (causaria regressão)**

**O que ela afirma:** derrubar 20 índices com `idx_scan = 0`, economizando ~840 MB.

**O que é verdade hoje:**

| índice | `idx_scan` | tamanho | veredito |
|---|---|---|---|
| `idx_sds_variant_id` | **3.501** | 26 MB | **EM USO — dropar é regressão** |
| `idx_snapshots_captured_at` | **14** | 1.672 kB | em uso (pouco) |
| `idx_product_relationships_canonical_pair` | 0 | 18 MB | de fato sem uso |
| `idx_pi_content_hash` | 0 | 6.592 kB | de fato sem uso |
| `idx_product_images_product_type_active` | 0 | 6.224 kB | de fato sem uso |
| `idx_stock_snapshots_supplier_branch_id` | 0 | 1.736 kB | de fato sem uso |
| outros 7 da lista | — | — | **já não existem** (derrubados por outro caminho) |

E a leitura é confiável: `pg_stat_database.stats_reset` é **NULL** — os contadores nunca foram
zerados, então `idx_scan = 0` significa mesmo "nunca varrido", e `3.501` significa mesmo "usado
3.501 vezes".

Dois erros na migration, portanto:
1. ela derrubaria um índice com 3.501 varreduras (`idx_sds_variant_id`), que é exatamente a
   ressalva que o próprio autor escreveu no cabeçalho ("confirm with DBA before applying") e que
   ninguém confirmou;
2. a economia real não é 840 MB e sim **~32 MB**, porque os índices grandes de `stock_snapshots` já
   foram derrubados.

**Decisão: não aplicar esta migration.** Se o espaço importar, o caminho é uma migration nova
derrubando só os 4 realmente sem uso (~32 MB) — ganho pequeno, risco baixo, e aí com rollback
trivial (`CREATE INDEX` com a definição atual, que `pg_get_indexdef` fornece).

---

## 3. `20261013180500` — DROP de 14 tabelas de backup → **aplicável, mas é a sua decisão**

As 14 **ainda existem** em produção (verificado hoje, 5,5 meses depois de criadas):

| tabela | linhas | tamanho |
|---|---|---|
| `backup_produto_ramo_atividade_20260625` | 63.626 | 7.264 kB |
| `_archive_product_seo_20260626` | 6.610 | 4.872 kB |
| `_archive_supplier_price_tiers_20260626` | 31.157 | 4.192 kB |
| `_bkp_kcvs_pre_normalize_20260624` | 4.058 | 904 kB |
| `_archive_product_ai_20260626` | 6.610 | 904 kB |
| `_bkp_kit_dims_20260619` | 962 | 184 kB |
| `_bkp_kit_color_from_name_20260624` | 446 | 104 kB |
| `_bkp_kit_pkg_material_20260624` | 292 | 64 kB |
| `_bkp_orphan_active_variants_20260619` | 53 | 40 kB |
| `_bkp_kit_packing_type_20260624` | 146 | 40 kB |
| `cnpj_backfill_audit` | 8 | 32 kB |
| `eco_backfill_log_20260625` | 22 | 32 kB |
| `eco_date_reconcile_log_20260626` | 2 | 32 kB |
| `material_reconcile_log_20260626` | 1 | 32 kB |

Total: **~18,6 MB e ~113 mil linhas**. E nada depende delas: `pg_constraint` mostra **0 FKs**
apontando para qualquer uma, e `pg_depend`/`pg_rewrite` mostram **0 views** dependentes.

**O que torna isso diferente das outras duas:** aqui não há erro na migration. Ela faz o que diz, o
levantamento dela confere com o estado de hoje, e o único motivo de não ter sido aplicada é que o
gate de rollback a recusava.

**Mas rollback de dado apagado não é SQL, é PITR.** Por isso ela não entrou junto com as duas
seguras na #4395: um arquivo de rollback com `CREATE TABLE` vazio faria o gate passar e daria a
impressão falsa de reversibilidade. A reversão honesta é restaurar o ponto no tempo no Supabase e
copiar as tabelas de volta — procedimento, não script.

**Decisão sua, em uma pergunta:** 18,6 MB de tabela de backup de 5,5 meses atrás, sem nada
apontando para elas — apagar ou deixar? Se você disser "apagar", eu entrego a PR com o cabeçalho de
rollback e um arquivo de rollback que **recusa executar** e imprime o procedimento de PITR com a
lista exata de tabelas e contagens acima, para ninguém achar que rodou e reverteu. Depende da #4395
estar na `main` (é ela que permite recibo "pendente" em migration que só ganha comentário).

---

## O que foi reaproveitado da #2984, no fim

| versão | destino |
|---|---|
| `20260916200000` (REVOKE PUBLIC em `fn_super_filtro`) | destravada na **#4395** — segurança real, PUBLIC ainda tem EXECUTE hoje |
| `20260916201000` (COMMENT do E19) | destravada na **#4395** |
| `20261022100010` | **obsoleta** — resolvida por outro caminho, provado por `EXPLAIN` |
| `20261022100011` | **não aplicar** — derrubaria índice com 3.501 scans |
| `20261013180500` | **pronta, esperando sua palavra** |

Nenhuma linha da #2984 foi cherry-pickada: ela truncava 5 migrations reais a uma linha (a
`20260917080000` perdia 232 linhas). O que foi reaproveitado dela foi o **diagnóstico**.
