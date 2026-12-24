# Kit Maker (`custom_kits`): RLS, colaboradores e concorrência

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
sintéticos.

A seção de colaboradores (medida em 2026-12-24) espelha `kit_collaborators`, `kit_save_requests`,
o índice `custom_kits_one_pinned_per_user_idx` e a versão **anterior** de `is_kit_owner`,
`is_kit_collaborator` e das suas políticas — ou seja, o estado do banco antes da migration.

**A suíte aplica a migration sob teste.** Depois da fixture, `run-tests.py` executa
`supabase/migrations/20261224100000_kit_collaborator_access.sql` no mesmo cluster descartável
(log em `migration.log`) e só então roda as verificações. Falha de migration aborta a suíte
(`Migration under test failed`) — ela não testa um estado hipotético.

O runner confere o que a migration precisa ter produzido: `is_kit_editor` e `set_custom_kit_favorite`
existem, `is_kit_collaborator` é `SECURITY DEFINER`, exatamente as duas políticas de colaborador
existem (subconjunto + inspeção de `qual`/`with_check`) e o trigger `trg_custom_kits_guard_owner`
está instalado. O snapshot vivo continua valendo para as 4 políticas originais; mudou lá, atualize
a fixture.

Queries usadas:

```sql
select policyname, cmd, roles, qual, with_check from pg_policies
 where schemaname='public' and tablename='custom_kits';
select pg_get_functiondef(p.oid) from pg_proc p
 where p.pronamespace='public'::regnamespace
   and p.proname in ('is_coord_or_above','is_supervisor_or_above','has_role',
                     'set_updated_at','fn_custom_kits_sync_user_id',
                     'is_kit_owner','is_kit_collaborator');
select policyname, cmd, roles, qual, with_check from pg_policies
 where schemaname='public' and tablename='kit_collaborators';
```

## Cobertura (79 verificações)

Usuários: A e B (`vendedor`), C (`supervisor`), D (`coordenador`); E (`edit`), F (`view`) e G
(alheio) entram na seção de colaboradores.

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
   RPC `save_custom_kit_atomic`, testada na seção 7.
6. Colaborador: E (`edit`) lê, salva e favorita o kit de A; F (`view`) lê mas não salva nem
   favorita; G (alheio) não vê nem o kit nem a linha de colaboração. O colaborador **não**
   consegue trocar `user_id` (vira dono) — o trigger `trg_custom_kits_guard_owner` responde 42501
   e o dono/coordenação continuam podendo transferir. `is_kit_collaborator` recusa responder
   sobre outra conta (evita sondagem de participação alheia).
7. RPCs oficiais: `save_custom_kit_atomic` aceita o colaborador `edit` (revision 1, replay do mesmo
   `request_id` não incrementa de novo) e devolve 40001 para `view` e para alheio;
   `set_custom_kit_favorite` libera dono e colaborador `edit`, nega 42501 para os demais e não
   incrementa `revision`; `set_custom_kit_pinned` é escopado ao **dono** do kit — o colaborador
   pina o kit compartilhado, o sweep limpa apenas os pins do dono e nunca toca kit de terceiro.

## Comportamento vivo registrado (não é endosso)

`is_coord_or_above` delega a `is_supervisor_or_above`, que só aceita
`dev`, `supervisor`, `admin` e `manager`. Um usuário com papel `coordenador` **não** vê kits de
outros vendedores. A suíte registra esse fato; mudar a regra é decisão de negócio e exige
migration própria, com a fixture atualizada junto.
