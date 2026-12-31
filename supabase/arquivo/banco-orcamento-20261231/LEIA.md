# Arquivo ? migrations do banco do or?amento que N?O entram

Origem: branch `banco-orcamento` (`ca6fb91da647723c94bfe22ea7b32271c92a0301`),
fechada sem merge. Medidas com `falta_de_verdade.py` e `compara-funcoes.py`
(ferramentas do coordenador, `PROTECOES/`).

Estas 5 **tiram** comportamento que roda hoje. Ficam guardadas aqui em vez de
virarem migration ? n?o s?o aplicadas por nenhum caminho autom?tico.

| Arquivo | O que tira | Decis?o |
|---|---|---|
| `20270103212000_coleta_do_catalogo_spot_em_dois_passos.sql` | Troca o corpo de 6.458 caracteres de `fn_spot_catalog_collect_sync` por um stub SQL de 1 linha | A coleta SPOT continua como roda hoje |
| `20270103221000_gravacao_do_fornecedor.sql` | Reescreve `compute_quote_snapshot_hash` (44 ? 15 linhas), mudando a f?rmula do hash de conflito | A f?rmula do hash do or?amento n?o muda |
| `20270103205600_coordenador_decide_desconto.sql` | Troca `is_supervisor_or_above` por `is_gestao_comercial`: o coordenador deixa de decidir desconto | O coordenador continua decidindo desconto (regra do dono) |
| `20270103215500_custo_da_embalagem_fora_da_leitura.sql` | P?e `fn_pode_ver_custo` em `fn_best_packaging_price`: a tela de embalagem fica vazia para quem n?o v? custo | Custo segue o que j? est? na main |
| `20270103200000_descontinuados_margem_e_fila_de_avisos.sql` | Altera `fn_get_discontinued_products` e cria `fn_margens_fornecedor` | Custo segue o que j? est? na main |

O restante das 27 est? na tag `arquivo/20261231/banco-orcamento-27-migrations`
(? `ca6fb91da6`), ou j? foi levado nos lotes da PR #6172.

Para trazer qualquer uma destas de volta: comparar linha a linha com o corpo que
est? em produ??o e provar que cada linha removida ? de prop?sito.
