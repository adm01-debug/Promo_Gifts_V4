# 2026-12-10 — Aplicação direta da arquitetura Bronze → Prata → Ouro

## Por quê
A fila do GitHub Actions estava parada: mais de 137 execuções na fila, e cada recibo de aplicação ficava em
`action_required` esperando clique. As 39 migrations da arquitetura (Fase 0 a F4c) já estavam testadas na cópia
integrada do banco (101 PASS / 0 FAIL na bateria `tests/sql/esteira/`). O dono autorizou por escrito, em 10/12/2026,
aplicar direto no banco e registrar no GitHub depois.

## Como foi feito
- Arquivo exato de cada PR, sem alteração. Impressão digital (sha256) de cada um em `supabase/MIGRATIONS_SYNC_LOG.md`.
- Cada migration numa transação única: `BEGIN; SET LOCAL lock_timeout='15s'; <arquivo>; INSERT no ledger
  (supabase_migrations.schema_migrations, created_by = 'claude-direto-dono-20261210'); COMMIT;`.
  Erro em qualquer ponto desfaz tudo, inclusive o registro no ledger.
- Ordem: a da fila do repositório. Primeiro as 3 de proteção (#4665 histórico arquivado, #4668 produto não se
  apaga, #4669 desativação só com pessoa), depois a fila principal, extras e `fase0.lista`.
- Executor: papel `postgres` (não superusuário), o mesmo do `db-apply-migration.yml`. 33 pela Management API e as
  6 últimas por conexão direta (o gateway web corta em 100 s).

## O que deu errado e foi corrigido antes de entrar
1. **#4684 (20261209160000)** falhou com `permission denied to set parameter "app.write_source"`:
   `ALTER FUNCTION ... SET app.<custom>` exige superusuário. Nas cópias os testes rodavam como `supabase_admin`.
   Corrigido na própria PR: o mapa função → origem foi para `public.fn_write_source_efetiva()`, que lê o
   `app.write_source` explícito e, se vazio, a função de origem na pilha (`GET DIAGNOSTICS PG_CONTEXT`).
   A #4686 (20261209170000) passou a ler a mesma função. Retestado como `postgres` não superusuário: 101/0.
2. **Limite de 2 min por comando** do papel `postgres`: a classificação de travas da #4684 leva ~75 s e a
   migration inteira ~9 min. Aplicada com `SET LOCAL statement_timeout = '25min'`.
3. **Versões repetidas entre PRs**: `20261209080000` existe em duas branches (a certa é a da #4671, dentro da
   #4667) e a #4777 foi renumerada para `20261209230300`. Conferido arquivo a arquivo contra a branch dona.

## Conferência na produção (leitura)
| indicador | antes | depois |
|---|---|---|
| produtos | 8.487 | 8.487 (nenhum apagado) |
| ativos sem Prata | 868 | 0 |
| ativos em categoria inativa | 52 | 0 |
| ativos com trava (`locked_fields`) | 7.851 | 7.551 (backup em `_bkp_locked_fields_20261209`) |
| histórico Bronze | 902.630 | 902.630 |
| pedidos de desativação pendentes | 172 | 421 (+249 da #4777, aguardando aprovação humana) |
| `product_edit_audit` | — | 32.307 linhas de baseline (classe `baseline`) |

Rotinas com falha depois da aplicação, todas anteriores a ela: `spot-stock-fast-sync` (estoque SPOT parado desde
06/12, ver abaixo) e `image-freshness-watchdog` (sem imagem nova há mais de 3 dias).

## Pendências
- Levar as PRs para a `main` (a aplicação já está no ledger; o `db-apply-migration.yml` pula versão aplicada).
- Estoque SPOT: `fn_spot_stock_collect_harvest` atribui o retorno em tabela de `fn_import_stock_from_spot` a uma
  variável `jsonb` e quebra com `invalid input syntax for type json` (correção por migration própria).
