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
- Os 41 arquivos de migration aplicados (39 BSG + 20261210150000 + 20261210160000) e os recibos já estão na `main`
  pela #4910 (byte a byte, conferido em 10/12). As PRs BSG seguem para a `main` só com o que não é migration
  (testes, rollbacks, docs).
- Estoque SPOT: a correção do `to_jsonb` (#4896) entrou, mas a resposta de `/stocks` ainda caía na varredura de
  60 min do harvest; a janela vai para 150 min na #4912.

## md5 dos statements no ledger (complementa os recibos da `main`)
| versão | md5(array_to_string(statements, E'\n')) |
|---|---|
| `20261206170000` | `5bd2cfadf480fdb3dc3f3fecff27abc0` |
| `20261206175000` | `65a4dd6c39bc12de9ea43966c46f956f` |
| `20261206175900` | `8090a2df56538e306a4409caa00a0fc0` |
| `20261206175950` | `f024db0e21b414a175cbb9d2d672c18c` |
| `20261206185000` | `1acf544223c83937b0531442d1cebf47` |
| `20261206210000` | `2e461e3686c5c21b3e5c5344421c657d` |
| `20261206220000` | `5c31f74e3928e688049d389b73bae490` |
| `20261206233000` | `81208c4242a5a526d38a4958829cc8da` |
| `20261206233500` | `27dda71bcdf20d1b796e64986f388008` |
| `20261207190000` | `0245813ec5f36b92438b799b5dd70f78` |
| `20261207200000` | `9cbba58801ee2ad387f2d585b102d32b` |
| `20261208160000` | `4b7c4b2375ce4ed0cd4860717a99576e` |
| `20261208170000` | `e10e4c9d85a3aadd5360650e82d23868` |
| `20261208180000` | `9c46eb98a6114162ecfd15630ac36b5b` |
| `20261208210000` | `1d7827ed6b626ab74d694e65e774c4eb` |
| `20261208220000` | `1d8e1382f3153a05283abd50cfde2bc2` |
| `20261208230000` | `e0cec0f08d8385e259f1b85d40f03aee` |
| `20261208233000` | `04ec34ff1b7b4d79e595bdddb35fd137` |
| `20261208235000` | `4997c02775e65577dcb0384de5b85432` |
| `20261209010000` | `841e8005d883342c8ac1613e7e91781d` |
| `20261209020000` | `b82d2cb428f029d36e24cc44d0911551` |
| `20261209030000` | `74cc88668d3e019561045886da46a3b0` |
| `20261209040000` | `575167dbbdc9046a6af315fdfecd7974` |
| `20261209050000` | `ca64db16f8c3162807f157b71c328ff7` |
| `20261209070000` | `08247363a7d360e69a183944e3ea7afc` |
| `20261209080000` | `a39bd2af5a19e053b47d9bab8f574586` |
| `20261209090000` | `df776bb37d459e87284825d5c991d617` |
| `20261209100000` | `5084063690975c885cc9eb632e5264e8` |
| `20261209110000` | `db40c734dc9c9360c0dbe72f1a37d017` |
| `20261209120000` | `f906111020c05711e209f073336e1e26` |
| `20261209130000` | `1ab230c6ef770b9746cf2c08ce8a7208` |
| `20261209140000` | `ef28825cf1a6dc1b256f9f3f2b9f665c` |
| `20261209150000` | `038b2efa93b2dbcabb294fd8cb780a30` |
| `20261209160000` | `bd0547eaabe831ae8f228c9670a4e70c` |
| `20261209170000` | `46f64334145cfa981d03de0f79a32982` |
| `20261209180000` | `11ddbe5d98a5db1383ea61a7f43c0d3e` |
| `20261209190000` | `08d2c595154599444392c2ffa9aa0e28` |
| `20261209200000` | `3407cdf11f2bcc741398aed3e633dc69` |
| `20261209230300` | `0d1134da67375e242525827eff833aa7` |
