# E194 — registro × arquivos × banco (corte `bc49466d04`, 02/01/2027)

Atualiza o relatório da #6234 (corte `d524a72d30`, 16 sem registro; hoje são 8, depois das aplicações de 01–02/01).
Produção lida só por `SELECT`; nada aplicado nem registrado.

| Medida | Valor |
|---|---|
| Linhas em `supabase_migrations.schema_migrations` / máxima | 3.495 / `20270105150000` |
| Arquivos `.sql` / versões na `main` | 3.497 / 3.492 (5 pares com `_repair_only_marker`) |
| **Arquivo sem registro** | **8** |
| **Registro sem arquivo** | **11** (11/11 em `scripts/migration-ledger-remote-only-allowlist.json`) |

## Como foi comparado
Cada um dos 8 arquivos rodou em transação desfeita (`ROLLBACK`) num banco de ensaio com a estrutura de produção
(1.678 de 1.678 funções iguais por md5), comparando funções, relações, colunas, permissões, policies, gatilhos, índices e
comentários antes e depois. Dados, comentários e a view ausente na cópia (`v_mfa_pendencias`) foram conferidos em produção.

## 8 arquivos sem registro

| Versão | O que é | Já está no banco? | Ação |
|---|---|---|---|
| `20261226110000` | 36 fotos de área SPOT passam a 500 px, com tabela de guarda | **Não**: 36 linhas em 190 px, 0 em 500, tabela de guarda ausente | **Aplicar** |
| `20261227100000` | Arquivo vazio (link público de kit, arquivado) | Nada a criar; as 2 funções do link não existem, como decidido | **Arquivar**: corpo vazio, sem rollback (preflight barra); manter o arquivo enquanto o baseline o citar |
| `20261227151000` | 16 policies com `(select auth.uid())` | **Sim**: 16/16 presentes, rodar não muda nada | **Arquivar**: superada pela `20270102090000`, já registrada (preflight barra) |
| `20261227180000` | Correção em 2 rotinas internas | **Sim**: rodar não muda nada | **Registrar** (via `apply`; rodou 2× no ensaio sem erro) |
| `20261229120000` | 6 colunas de reposição em `product_variants` e 2 descrições | Colunas **sim**; as 2 descrições em produção têm outro texto | **Registrar** (via `apply`; efeito único: troca as 2 descrições pelo texto do arquivo) |
| `20270102130000` | Estoque Asia: liga a Prata pela variante | **Não**: função com o corpo anterior | **Aplicar** |
| `20270102160000` | `record_platform_failure` sem `RETURNING` | **Não**: função com o corpo anterior | **Aplicar** |
| `20270103120000` | Leitura de `v_mfa_pendencias` pela tela e descrição da view | Permissão **sim**; descrição nova **não** | **Aplicar** (muda só a descrição). Não usar o rollback: ele retira uma leitura que já existia antes |

## 11 registros sem arquivo

| Versão | O que é | Já está no banco? | Ação |
|---|---|---|---|
| `001` | Marcador sem nome e sem SQL | Não há objeto a comparar | **Arquivar**: marcador antigo |
| `002` | idem | idem | **Arquivar**: marcador antigo |
| `003` | idem | idem | **Arquivar**: marcador antigo |
| `004` | idem | idem | **Arquivar**: marcador antigo |
| `005` | idem | idem | **Arquivar**: marcador antigo |
| `2026062311292414001` | Caminho completo de categoria: 3 funções e 2 gatilhos | **Sim**, os 5 existem (o registro guarda só resumo do SQL) | **Arquivar**: já no baseline; `trg_propagate_fpr` não tem `CREATE TRIGGER` em migration |
| `20260623_bugalert1` | Ajuste da view `v_system_alerts` | **Sim**, a view existe | **Arquivar**: redefinida por migrations do repositório |
| `20260623_create_process_notifications_queue_rpcs` | 2 funções da fila de notificações | **Sim**, as 2 existem | **Arquivar**: redefinidas até a `20270102145100` |
| `20260623_fix_google_provider_secret_name` | Troca o nome do segredo do provedor Google | **Sim**: 0 linhas com o nome antigo, 1 com o novo | **Arquivar**: repetido na `20260916181609` |
| `20260712` | 6 policies, 3 índices e RLS em 2 tabelas | **Parcial**: RLS ligada; 0/6 policies (há outras no lugar); 1/3 índices, com outra definição | **Arquivar**: substituído; não recriar |
| `20261223150000` | Link de revista por cliente (registro sem SQL) | **Sim**: 3 tabelas e 7 funções | **Arquivar**: número em colisão; o arquivo é a `20261223180000`, registrada |

"Arquivar" nos 11 = manter na allowlist como registro sem arquivo; nenhuma escrita no banco.

## Baseline `20270102145000`: 6 versões marcadas como cobertas que não estão no registro
`20261226110000`, `20261227100000`, `20261227180000`, `20270102130000`, `20270102160000` e `20270103120000` constam em
`supabase/baseline/20270102145000_ledger_versions.json` (gerado em 29/12) e não estão no registro de produção. Versão
coberta pelo baseline não é reaplicada pelo `db-schema-drift-check`, então o verde dele não mostra que `20261226110000`,
`20270102130000` e `20270102160000` estão pendentes. A próxima rotação do baseline depois das aplicações corrige a lista.

## Trava de reaplicação antiga (`9f5e29f164`, #6019)
Script real `scripts/preflight-migration-apply.mjs --require-live`, com o registro de produção (3.495 versões) copiado no
banco de ensaio:

| Caso | Resultado |
|---|---|
| Versão antiga fora do registro (`20261225120000`), função redefinida depois | barrada: `reaplicação antiga ... já definido pela versão mais nova 20270102145000` |
| Superada (`20261227151000`) | barrada: `está superada por 20270102090000` |
| Já registrada (`20261223180000`, `20261225120000`) | barrada: `já está em supabase_migrations.schema_migrations` |
| Arquivo inexistente / sem versão | recusada (`nenhum arquivo`, saída 1) / saída 2 |
| Sem registro, menor que a máxima, não superada (6 dos 8) | liberada |
| SQL inválido, com o comando de aplicação do workflow | falha; 0 objeto e 0 registro |
| `authenticated`/`anon` gravando no registro | `permission denied` |
| Duas execuções ao mesmo tempo | não simulado; o workflow serializa (`concurrency: db-ddl-serial`) |

## O que depende do dono
1. "Pode aplicar", pelo `db-apply-migration.yml`, nesta ordem: `20261227180000`, `20261229120000`, `20270103120000`,
   `20270102160000`, `20270102130000`, `20261226110000`. As 6 passam no preflight.
2. `20261227100000` e `20261227151000` continuam sem registro (o preflight barra, e `repair-only` só aceita versão que já
   está no registro). Para a conta chegar a zero, é preciso decidir: manter como exceção documentada ou retirar os
   arquivos junto da rotação do baseline.

## Correção de registro
`supabase/MIGRATIONS_SYNC_LOG.md` tem uma linha dizendo que a `20261226110000` foi aplicada fora do workflow; o registro e
os dados de produção mostram que não foi.
