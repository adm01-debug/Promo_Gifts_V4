# Kit Maker (`custom_kits`): RLS com dois usuários e concorrência

Testa as políticas vivas de `public.custom_kits` com usuários sintéticos em conexões
PostgreSQL reais e separadas. Não usa banco de produção, `DATABASE_URL` nem credenciais.

```sh
npm run test:custom-kits-rls:postgres                       # Docker: postgres:17.6, --network none
python3 tests/sql/custom-kits-rls/run-tests.py \
  --pg-bin /usr/lib/postgresql/16/bin --output-dir work/custom-kits-rls-sql   # sem Docker
```

- **Docker (padrão, igual ao Gate 2.5):** contêiner com rótulo de dono, sem rede e sem porta
  publicada; SQL só por `docker exec`; a limpeza confere o rótulo antes de remover.
- **`--pg-bin`:** o runner cria um cluster descartável próprio (`initdb` numa pasta temporária
  nova, só socket Unix, `listen_addresses=''`), para e apaga ao fim. Como root, usa
  `runuser -u postgres`.
- Sem Docker e sem `--pg-bin`: `static-pass` local, falha no CI (`scripts/lib/missing-prerequisite.sh`).

Resultado em `<output-dir>/sql-test-results.json` e `sql-tests.log`.

## O que a fixture espelha

`fixture.sql` reproduz, lido de produção (`doufsxqlfjyuvxuezpln`) em 2026-12-01 só com `SELECT`:
colunas, defaults, constraints e triggers de `custom_kits`; RLS habilitada e não forçada; grants
de tabela; as 4 políticas (`ck_select/update/delete_own_or_coord`, `ck_insert_self`, todas
`TO authenticated`) e o corpo de `is_coord_or_above`, `is_supervisor_or_above`, `has_role`,
`set_updated_at` e `fn_custom_kits_sync_user_id`, com a ACL de `EXECUTE`. Não é dump: dados são
sintéticos. O runner compara o `pg_policies` da fixture com o snapshot vivo (`LIVE_POLICIES`);
se a política mudar em produção, atualize os dois. Queries usadas:

```sql
select policyname, cmd, roles, qual, with_check from pg_policies
 where schemaname='public' and tablename='custom_kits';
select pg_get_functiondef(p.oid) from pg_proc p
 where p.pronamespace='public'::regnamespace
   and p.proname in ('is_coord_or_above','is_supervisor_or_above','has_role',
                     'set_updated_at','fn_custom_kits_sync_user_id');
```

## Cobertura (43 verificações)

Usuários: A e B (`vendedor`), C (`supervisor`), D (`coordenador`).

1. B não lê, não altera, não apaga e não toma posse do kit de A (e vice-versa).
2. `INSERT` com `user_id` de outro é negado (42501); sem `user_id`, o trigger grava o chamador;
   o dono não consegue repassar o kit (`WITH CHECK`); `authenticated` sem `sub` não vê nem insere.
3. C vê e altera/apaga os kits de A e B, mas não insere em nome de A (`ck_insert_self` não tem
   exceção para coordenação).
4. A e B em duas conexões simultâneas, cada um com transação aberta no próprio kit: a tentativa
   no kit do outro volta 0 linha **sem esperar o lock** (a RLS filtra antes de travar a linha),
   sem vazamento e sem deadlock; os dois commits preservam só a escrita do dono.
5. Duas abas do mesmo dono (e dono × supervisor) no mesmo kit: a segunda espera o lock e a última
   escrita confirmada vence. `UPDATE` direto não incrementa `revision`: o controle otimista fica na
   RPC `save_custom_kit_atomic`, fora do escopo desta suíte.

## Comportamento vivo registrado (não é endosso)

`is_coord_or_above` delega a `is_supervisor_or_above`, que só aceita
`dev`, `supervisor`, `admin` e `manager`. Um usuário com papel `coordenador` **não** vê kits de
outros vendedores. A suíte registra esse fato; mudar a regra é decisão de negócio e exige
migration própria, com a fixture atualizada junto.
