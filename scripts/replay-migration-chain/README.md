# Replay da cadeia de migrations

Harness local para responder uma pergunta que nenhum gate do CI responde hoje:
**a cadeia de `supabase/migrations/` reconstrói o banco a partir do zero?**

Sobe um cluster PostgreSQL descartável, aplica as migrations em ordem e relata o que
quebra. **Não toca em nenhum projeto Supabase** — nem para ler.

## Por que isso existe

O Supabase Preview da PR #5582 reprovou com `column p.slug does not exist` ao criar
`analytics.mv_product_cards` (migration `20260512000000_bootstrap_missing_application_schemas.sql`).
Produção está sã — a coluna existe lá —, mas **nenhuma migration a declara**. Corrigir
só aquela coluna moveria a falha para a próxima, por um número desconhecido de ciclos.
Este harness mede o tamanho real do problema em vez de adivinhar.

## Como rodar

Precisa de root (usa `su postgres`) e de um PostgreSQL instalado localmente
(`/usr/lib/postgresql/17/bin`; ajuste com `PGBIN`).

```bash
sudo bash scripts/replay-migration-chain/start-cluster.sh
```

```bash
sudo python3 scripts/replay-migration-chain/truth.py
```

```bash
sudo python3 scripts/replay-migration-chain/rebuild.py
```

```bash
sudo python3 scripts/replay-migration-chain/chain.py
```

Variáveis: `PGREPLAY_DIR` (padrão `/tmp/pgreplay`), `PGREPLAY_PORT` (`55432`),
`PGBIN`, `REPO_ROOT`.

## Os arquivos

| arquivo | papel |
|---|---|
| `start-cluster.sh` | cria e sobe o cluster descartável |
| `bootstrap.sql` | andaime do Supabase: roles, schemas, `auth.*`, `storage.*`, `cron.*`, `net.*`, `vault.*`, `supabase_migrations.schema_migrations` |
| `extra.sql` | complementos (colunas de `auth.users`, `vault.create_secret`) |
| `truth.py` | cria o banco `truth` = baseline aplicado (fonte canônica) |
| `supply.py` | extrai a definição de um objeto do catálogo de `truth` (coluna, tabela, view, matview, função, enum, domain, composite) |
| `rebuild.py` | **a medida confiável**: baseline + migrations posteriores a ele |
| `chain.py` | replay da cadeia histórica inteira, suprindo do `truth` o que a cadeia não declara |

## O que foi medido (18/12/2026, PostgreSQL 16.15)

### A cadeia histórica não reconstrói o banco

`chain.py` sobre as 3435 migrations, a partir de um banco limpo:

| rodada | aplicaram | falharam | objetos que a cadeia não declara |
|---|---|---|---|
| supridor por regex sobre o baseline | 2712 | 723 | 450 |
| supridor pelo catálogo de `truth`, com colunas `GENERATED` | 2558 | 877 | 267 |

**O número de falhas não é absoluto**: muda conforme o supridor consegue suprir mais ou
menos, porque cada migration que falha cedo deixa de revelar as quebras seguintes. A
leitura correta é a ordem de grandeza — são **centenas** de pontos de quebra, não um bug
pontual. Qualquer afirmação de "são exatamente N" seria falsa.

As classes de falha mais frequentes misturam defeito real e limitação do harness:

- `type "X" does not exist`, `relation "X" does not exist`, `column X.Y does not exist`
  — objetos que a cadeia usa e nunca declara (defeito real);
- `CREATE INDEX CONCURRENTLY cannot run inside a transaction block`,
  `publication "supabase_realtime" does not exist`, `function cron.schedule(...)`
  — o harness roda cada migration em transação única e não tem as extensões do
  Supabase (ruído do harness, não defeito);
- `there is no unique or exclusion constraint matching the ON CONFLICT specification`,
  `multiple primary keys for table "X"`, `cannot change return type of existing function`
  — efeito em cascata de objetos supridos sem as constraints originais.

### O baseline reconstrói — e esse é o caminho

`rebuild.py`: banco limpo → `supabase/baseline/20261224231000_baseline_schema.sql` → as
86 migrations posteriores ao snapshot (corte `20261215`).

```
baseline: 1090 erros
    1064 ERROR:  unrecognized privilege type "maintain"
      15 ERROR:  publication "supabase_realtime" does not exist
      11 ERROR:  extension "<pg_cron|pg_net|http|...>" is not available

21 migrations posteriores a 20261224231000:
=== 20/21 aplicaram; 1 falharam
```

**Os 1090 erros do baseline são todos do harness, não dele.** `maintain` é um privilégio
que só existe no PostgreSQL 17 — e o Supabase roda PG17, onde os 1064 passam. A
publication e as 11 extensões existem no Supabase gerenciado. Nenhum erro estrutural:
459 tabelas, 205 views, 12 matviews, 1545 funções, 17 tipos e 8422 colunas foram criados.

A única migration que falha é `20261226030000_cores_mesmo_nome_mesmo_tom.sql`, com
`ERROR: tom de destino ausente ou repetido em color_variations` — uma asserção de
**dados** da própria migration, que só passa com as linhas de produção. Em banco vazio
falhar é o comportamento correto dela, não um defeito de schema.

## Correções do harness (25/12/2026)

Ao rodar o harness pela primeira vez em PostgreSQL 17, três defeitos apareceram — e o
pior deles fazia o harness **reportar sucesso falso**:

1. **`truth.py` e `rebuild.py` relatavam "0 erros" e criavam 0 objetos.** O usuário
   `postgres` não consegue ler `/home/joaquim_ataides` (`750`), e o `psql` **sai com
   código 0** quando não abre o arquivo — não com erro. O `-f` apontava direto para o
   home. Agora o baseline é **copiado para o `WORKDIR`** (que já é do `postgres`) antes
   de rodar, e `Permission denied` derruba o script com mensagem explícita.
2. **O `truth.py` aceitava um baseline que não aplicou nada.** Passa a abortar se o
   banco terminar com menos de 100 tabelas (o esperado é ~450).
3. **O corte do replay estava errado.** O baseline se chama `20261224231000`, mas o
   cabeçalho dele diz `Gerado em 2026-12-15`. Usar o carimbo como corte deixava
   **40 migrations** (15/12 a 24/12) fora do replay — entre elas a
   `20261221120000_crm_deals_quote_sync`, que cria `public.crm_deals`. Resultado:
   `20261227000000_crm_deal_stage_lifecycle` falhava com `relation public.crm_deals
   does not exist` **mesmo a tabela existindo em produção**. O corte padrão passou a
   ser `20261215` (a data de geração do snapshot, que é a verdade do baseline).

Também passou a rodar em **PostgreSQL 17** (o Supabase roda 17). Em PG16 o baseline
gerava 1064 erros de `unrecognized privilege type "maintain"`, que não existem em PG17.

### Medida depois das correções (PostgreSQL 17)

`rebuild.py` com o corte `20261215` sobre as **86 migrations** posteriores ao snapshot:

```
=== 70/86 aplicaram; 16 falharam
```

As 16 falhas têm causa conhecida e **nenhuma é defeito novo do harness**:

- **6 `already exists`** — o snapshot de 15/12 já contém o objeto (o baseline é mais
  novo que o carimbo do arquivo);
- **3 `deriva: ... md5 ... difere`** e **2 asserções de contrato** — guardas que só fazem
  sentido contra o banco vivo;
- **2 `pg_cron`/`pg_net` ausentes** e **1 Base URL de Edge Functions** — extensões e
  configuração que só o Supabase gerenciado tem;
- **1 `mv_product_cards has not been populated`**, **1 carga com 383 regras de dados de
  produção**, **1 `tom de destino ausente`** — asserções de **dados**.

O `baseline` isolado continua criando o schema inteiro: **8.415 colunas** em `public`,
com 26 erros esperados (15 da publication `supabase_realtime`, 11 das extensões).

## Conclusão

Reconstruir o banco do zero pela cadeia histórica exigiria corrigir centenas de elos,
muitos deles em migrations já aplicadas em produção. Reconstruir pelo baseline mais as
migrations posteriores **funciona hoje, medido acima**.

Trocar o ponto de partida da reconstrução é decisão de arquitetura: cai na REGRA 7 do
`AGENTS.md` (migration/DDL de produção e arquitetura ficam para o dono aprovar). Este
harness entrega a medida e o procedimento; a troca em si aguarda `APROVADO`.
