# Resgate de trabalho de agentes encontrado em bancos Docker orfaos

Estes arquivos **nao sao migrations** e **nao devem ser aplicados automaticamente**.
Cada `.sql` traz a definicao (DDL) de objetos que existiam em bancos de teste criados por agentes
(volumes Docker orfaos) e que **nao apareciam em nenhuma migration** deste repositorio nem de outro.

Foram preservados aqui para nao se perder nada antes da limpeza desses volumes. Muitos itens sao
sondas descartaveis (`dbg*`, `trg1`, `nova3`...). Outros podem ser trabalho real; revisar e, se for o
caso, transformar em migration propria.


| Arquivo (hash do esquema) | Bancos que o continham | Objetos |
|---|---|---|
| `5a545b8cdab7.sql` | 1 | FUNCTION:check_query_denials |
| `5faab3b61960.sql` | 1 | POLICY:uo_self |

| `5a545b8cdab7.sql` | 1 | FUNCTION:check_query_denials |
| `5faab3b61960.sql` | 1 | POLICY:uo_self |
