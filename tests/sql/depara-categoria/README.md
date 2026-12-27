# De-para de categoria: testes em PostgreSQL 17 isolado

Rodar na raiz do repositório com o Docker local disponível (imagem `postgres:17.6`, a mesma do Gate 2.5):

```sh
npm run test:depara-categoria:postgres
```

O runner aplica as migrations reais, nesta ordem, sobre `fixture.sql`:

- `supabase/migrations/20261208210000_depara_categoria_mais_especifica.sql` (motor: mais fundo, nunca rebaixa)
- `supabase/migrations/20261208230000_depara_xbz_asia_spot.sql` (leitura dos códigos de XBZ, Asia e Spot)
- `supabase/migrations/20261208233000_depara_cobertura.sql` (extração em `fn_depara_codigos` e painel)

e testa também `supabase/rollbacks/20261208233000_rollback.sql`. Mesmo isolamento do
`tests/sql/device-trust`: container com rótulo de dono, `--network none`, sem porta publicada, SQL só por
`docker exec`; não usa `DATABASE_URL` nem credencial do Supabase. Sem Docker segue
`scripts/lib/missing-prerequisite.sh`: falha no CI (`CI`/`GITHUB_ACTIONS` ou `REQUIRE_LIVE=1`) e
`static-pass` explícito fora dele.

A fixture tem só as colunas que `fn_promote_padronizacao`, `fn_depara_categoria`, `fn_depara_codigos` e o
painel leem ou gravam (nomes e tipos medidos na cópia do banco de 02/12/2026) e os ids reais dos 4
fornecedores, para que as migrations rodem os próprios cadastros. Não é réplica do banco de produção nem
prova de que algo foi aplicado lá.

Casos cobertos: extração dos 4 formatos (So Marcas `|`, Asia chaves de `categorias`, Spot
`TypeCode_SubTypeCode` e `TypeCode`, XBZ `supplier_categories[*].path`); destino mais fundo; código marcado
para ignorar; nunca tira produto de subcategoria final; nunca sobe nem troca de ramo; aprofunda no mesmo
ramo; `locked_fields`; erro no de-para vira WARNING sem derrubar a importação; números do painel
(novos em final/mãe/sem categoria, ativos em mãe, códigos sem cadastro, sem destino e com destino inativo,
período e filtro por fornecedor); 42501 para não-admin; sem EXECUTE para `anon`; reaplicar a migration;
rollback.

Resultado em `sql-test-results.json` (com o sha256 de cada SQL testado), `sql-tests.log` e um log por
migration aplicada na pasta de `--output-dir`.
