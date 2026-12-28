# Triagem de issues

## Processo

Uma vez por mês, ou quando houver mais de 20 abertas:

1. Listar: `gh issue list --state open --limit 200`.
2. Issue aberta por workflow (`perf-slo`, `db-warning`, `capacity-growth`, `drift-check`, `ddl-out-of-band`,
   `ci`): vale a última ocorrência; fechar quando o workflow passar sem o achado.
3. Issue de pessoa ou agente: procurar a PR/migration que a resolveu e conferir o estado real (banco ou run).
   Fechar só com a prova escrita no comentário; PR fechada sem merge não é prova, migration no ledger também não:
   conferir o objeto.
4. Sem atividade há 60 dias e sem prova de que ainda acontece: comentar pedindo confirmação.
5. Falha de segurança não se descreve em documento do repositório.

## Primeira rodada (27/12/2026, 14 abertas; nada foi fechado)

| Issue                             | Situação                                                          | Próximo passo        |
| --------------------------------- | ----------------------------------------------------------------- | -------------------- |
| #6038, #5428, #4928, #4622, #4610 | automáticas e recentes ou de prioridade alta                      | manter; tratar       |
| #5451, #5448, #4623               | automáticas, prioridade baixa                                     | manter               |
| #4582                             | fila parada em 07/12; houve execuções concluídas depois           | candidata a fechar   |
| #5638                             | token respondia 401 em 21/12; o próprio comentário diz que voltou | candidata a fechar   |
| #5762                             | consolidação de PRs de 24/12                                      | conferir o que resta |
| #4584                             | ainda aberta de verdade                                           | manter               |
| #4576                             | decisão do dono                                                   | manter               |
| #264                              | plano de 05/2026 com poucas pendências                            | conferir e fechar    |
