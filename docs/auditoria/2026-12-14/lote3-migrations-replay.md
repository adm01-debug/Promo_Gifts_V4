# Lote 3 (backend) — reescrita de 44 migrations para replay: preservado, não mergeado

**Data:** 2026-12-14
**Origem:** branch `copilot/feat-lote3-backend-261212-1655` (commits `1f3877f8ed`, `8e0428e5a0`)
**Arquivamento:** `refs/arquivo/2026-12-14/sem-pr/copilot/feat-lote3-backend-261212-1655` (`8e0428e5a0`) — ref no GitHub, não expira como branch.

## O que a branch faz

Reescreve **44 migrations antigas** para que um replay do histórico (`db reset`, baseline novo, shadow do E40) não aborte em cascata quando um objeto não existe no banco de destino, e registra os rollbacks que faltavam. Duas peças de valor:

1. **Guards `to_regclass` / `to_regproc` em blocos `DO`** (10 arquivos) — pulam o comando quando o objeto ausente, preservando o efeito quando ele existe.
2. **`DROP ... IF EXISTS` antes de criar** e restauração de ACL — tornam arquivos reaplicáveis.

## O que foi medido (evidência)

Dry-run dos 44 arquivos num Postgres 16 vazio, um banco por arquivo, comparando `main` × branch:

| | erros no banco vazio |
| --- | --- |
| `main` | **313** |
| branch | **195** |

Os erros que sobram são artefatos de banco vazio (`role "anon" does not exist`, `function ... does not exist`), não regressão: os 3 arquivos que "pioram" adicionam comandos de ACL legítimos que só falham porque o banco de teste está sem roles.

Sintaxe dos 44 arquivos: `pglast` faz parse sem erro — antes e depois.

## Por que **não** foi mergeado

**14 dos 44 arquivos** não são hardening: o corpo original foi **substituído por no-op deliberado** ("MIGRATION OBSOLETA - no-op deliberado"). Exemplos:

| Arquivo | Corpo atual da branch |
| --- | --- |
| `20260602130000_fix_ai_description_queue_rls_policy.sql` | as 4 policies granulares viraram comentário ("`ai_description_queue` não existe") |
| `20261206140000_dp_promo_colaboradores_publicos.sql` | `CREATE FUNCTION promo_colaboradores_publicos()` virou comentário ("pertence ao banco do DP") |
| `20260917080000_e35_fix_reposicao_backfill_perf.sql` | precondições + backfill viraram comentário |
| `20260917100000_e37_split_genuine_multistatement_cron.sql` | 113 statements viraram comentário |
| `20260920120000_fix_handle_new_user_missing_profiles_user_id.sql` | correção do `handle_new_user()` virou comentário |
| `20261027220000` / `20261027233000` / `20261027234500` (xbz uploader) | desativar/reativar cron e a allowlist de secret viraram comentário |
| `20261206080000_close_public_mockup_avatar_buckets.sql` | `ALTER TABLE ... ADD COLUMN` dos buckets virou comentário |

Trocar o corpo por no-op **muda o que um baseline novo reproduz**: uma migration cujo corpo é apagado deixa de criar a função/policy/coluna num ambiente novo, e o defeito só aparece em runtime. Isso é o oposto de "terminar o trabalho do outro agente" — é um descarte silencioso dentro de um lote apresentado como melhoria. O corpo está no histórico git, mas quem montar o baseline não vai consultá-lo.

Somando: todos os 44 arquivos já estão no ledger de produção. Mudá-los **não afeta o banco vivo**; o único efeito é num replay, e é justamente aí que os 14 no-ops criam divergência.

## Comando para retomar (executável)

```
git fetch origin 'refs/arquivo/2026-12-14/sem-pr/*:refs/remotes/arquivo/*'
git diff origin/main...refs/remotes/arquivo/2026-12-14/sem-pr/copilot/feat-lote3-backend-261212-1655
```

Critério para aplicar num próximo ciclo, **arquivo a arquivo**:

1. arquivo é guard (`to_regclass`/`to_regproc`) e o corpo original continua presente → aplicar;
2. arquivo é no-op → só aplicar com decisão registrada por arquivo (motivo medido + o que o baseline perde) e um `docs/` que diga quem consome o objeto;
3. nunca aplicar o lote inteiro de uma vez.

## Resgate já feito fora deste lote

`20261207031500_perf_spot_prices_indice_e_set_based.sql` tinha CTE inválida (`WITH parsed AS (...), WITH base AS (...)`) e foi corrigido em PR própria, com a correção reduzida ao que faltava — é o único item deste lote com defeito real de execução.
