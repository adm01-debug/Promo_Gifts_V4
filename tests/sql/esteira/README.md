# Bateria da esteira Bronze -> Prata -> Ouro

Valida de ponta a ponta, contra uma **cópia** do banco, o caminho do dado do fornecedor até o produto no Ouro.
Hoje nenhum outro teste executa a esteira (doc 17, seção 2 J). Cada arquivo roda em `BEGIN ... ROLLBACK`:
nada fica gravado, nem na cópia.

## Como rodar

```bash
tests/sql/esteira/run.sh            # cópia padrão: ~/projetos/_tmp/claude/pp_0812/qw.sh 6
tests/sql/esteira/run.sh 6          # cópia numerada (qw.sh N)
tests/sql/esteira/run.sh restore_w6 # nome de banco, direto pelo docker exec
tests/sql/esteira/run.sh 6 04_campo_travado.sql 08_invariantes.sql   # só alguns arquivos
```

Saída: uma linha por verificação (`PASS|FAIL|SKIP`, fornecedor, cenário, detalhe) e o placar no fim.
Código de saída: `0` sem FAIL, `1` com FAIL, `2` erro de execução (arquivo sem ROLLBACK ou com COMMIT é recusado).

Variáveis: `QW` (caminho do `qw.sh`), `CONTAINER`, `PSQL_CMD` (comando psql completo, lê SQL da entrada padrão),
`APLICAR` (veja abaixo).

**Nunca rode contra produção.** O teste usa `supabase_admin` e `session_replication_role = replica` para datar o
Bronze de teste dois dias atrás (preparo da fixture, sempre dentro da transação).

## O que cada arquivo mede

Fornecedores: XBZ, Spot (Stricker), Asia e Só Marcas. Cada um recebe uma linha bruta clonada de um produto
saudável do próprio fornecedor (outro código, nome com sufixo `ZZESTEIRA`), pela função de ingestão real
(`insert_supplier_product_raw` / `upsert_supplier_stock_raw` / `fn_ingest_asia_api_batch`), e a esteira roda como o
cron (`fn_standardize_supplier` + `fn_promote_supplier`).

| Arquivo | Cenário |
|---|---|
| `01_ingestao_promocao.sql` | Produto novo chega ao Ouro com categoria, preço, variantes, imagem e vínculo com a Prata coerentes |
| `02_reenvio_sem_mudanca.sql` | Reenvio idêntico: sem versão nova no histórico, Ouro igual, lote e "visto em" avançam |
| `03_so_estoque.sql` | Só o estoque muda: chega ao Ouro pelo caminho de estoque de cada fornecedor, sem criar trava falsa e sem apagar pendência de cadastro |
| `04_campo_travado.sql` | Pessoa edita nome, descrição e custo; o fornecedor manda outros valores; o Ouro mantém o da pessoa e a Prata recebe o novo |
| `05_nunca_apagar.sql` | DELETE em `products` falha; o expurgo do histórico não perde linha; nenhuma função apaga produto/Prata/histórico |
| `06_desativacao.sql` | Fornecedor inativo/ausente não desativa produto; o cron "fantasmas" só cria pedido; aprovar sem pessoa é recusado |
| `07_idempotencia.sql` | Promover duas vezes (e reabrir o Bronze) dá o mesmo Ouro, sem duplicar |
| `08_invariantes.sql` | Consultas que devem dar 0 linhas: ativo sem `padronizacao_id`, principal da PCA divergente, sem principal, categoria inativa, produto em "Outros", trava (`locked_fields`) criada depois da trilha sem linha `humana` em `product_edit_audit` (as travas antigas entram como linha de base informativa, 8.6b, sem FAIL) |
| `37_f24b_sm_site_promote_pela_prata.sql` | F2.4 parte 2: `fn_sm_site_promote` (Só Marcas) grava a Prata do site e alimenta o Ouro por ela; Ouro final igual ao da função antiga (cópia em `pg_temp`), fill-only, idempotência, ACL. Precisa de `APLICAR=supabase/migrations/20261211040000_f24b_sm_site_promote_pela_prata.sql` (sem ela: SKIP) |
| `09_trilha_edicao_humana.sql` | Pessoa logada edita: trava e grava `product_edit_audit`; origem pipeline não trava nem grava; UPDATE sem pessoa e sem origem não trava e vira `origem_desconhecida`; trilha só de inserção; só admin lê (migration 20261209170000, F3.2) |

`_lib.sql` é a biblioteca (funções em `pg_temp`, fixture e funções de captura do estado do Ouro); `_fim.sql` imprime o
resultado. Os dois são expandidos por `run.sh`, porque o psql roda dentro do container e não enxerga esta pasta.

## SKIP: cenários que dependem de PR ainda não aplicada

O teste detecta pelo catálogo se a correção existe e marca `SKIP` quando não existe:

| Verificação | Depende de | Detecção |
|---|---|---|
| `5.1` DELETE em `products` falha | PR #4668 | gatilho `BEFORE DELETE` em `products` |
| `6.2`, `6.3` desativação só por pessoa | PR #4669 | gatilho `trg_pdr_exige_aprovador_humano` |
| `5.2` expurgo sem perda | PR #4665 | tabela `supplier_products_raw_history_archive` (sem ela o teste roda e falha, mostrando a perda) |

Para ver o "depois" sem aplicar nada no banco, injete a migration dentro da transação de cada teste:

```bash
APLICAR="/caminho/20261209020000_products_bloqueia_delete.sql" tests/sql/esteira/run.sh 6 05_nunca_apagar.sql
```

A migration entra antes dos cenários, sem seu `BEGIN/COMMIT`, e some no `ROLLBACK`.

## Fixture e limpeza

Pai de teste: `ZZE<tag><FORN>1`. A fixture nunca sobrescreve linha real (há guarda de colisão) e tudo é desfeito no
`ROLLBACK`. Para fixar o produto-modelo de um fornecedor: `SET LOCAL esteira.molde_<CODE> = '<referência>'` antes
do `\ir _lib.sql`.

## Limites conhecidos

- Os cenários 8.x medem o banco inteiro como ele está; os demais usam produtos de teste.
- `8.6` considera "edição humana registrada" uma linha de `audit_log` (com `user_id`) ou de `admin_audit_log` do
  produto. Hoje nenhuma rotina grava isso para `products`, então todo produto com trava falha.
- Estoque da Asia (`3.1`): o teste manda `qtd_estoque` nas variações pela ingestão e roda `fn_process_asia_stock_pending`; hoje o estoque do Ouro fica em 0 antes e depois. A causa não foi investigada aqui (fora do escopo do teste).
