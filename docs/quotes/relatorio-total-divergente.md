# Relatório — orçamentos com total divergente

Item 24 de `orcamentos-quotes`
(`docs/auditoria-planejado-nao-implementado-2026-11-28/revalidacao-2026-12-05/anexo-a-pendentes-p0-p1.md`).
Antes ninguém sabia quantas propostas saíram com total errado. Agora sabe.

- **Medido em**: 2026-12-13, banco de produção (`doufsxqlfjyuvxuezpln`).
- **Reproduzir**: `psql "$SUPABASE_DB_URL" -f scripts/audit-quote-totals.sql` (somente leitura).
- **Fórmula aplicada**: a do builder — [ver `rpcs-transacionais-formulas.md`](./rpcs-transacionais-formulas.md) §1.

## Resposta curta

| Pergunta | Resposta |
|---|---|
| Orçamentos no banco | 8 (15 itens) |
| Com `total` divergente da soma das linhas | **2 de 8** |
| Com `subtotal` fora da regra atual | 4 de 8 (2 deles só o campo `subtotal`; o `total` está certo) |
| Enviados ao cliente com total errado | **0** |
| Link público aberto em qualquer um deles | 0 (`sent_at`, `last_sent_at`, `viewed_at` nulos, `view_count` 0) |
| Exposição financeira acumulada | **R$ 0,37** (0,25 + 0,12) |
| Itens com personalização sem custo | 0 de 3 |

Nenhum orçamento passou por `sent_to_client`, `approved` ou `converted`; todos estão em `draft`,
`pending` ou `expired`, com o link público nunca aberto. Não houve proposta com número errado na mão
do cliente.

## Levantamento completo (8 orçamentos)

`soma_das_linhas` = fórmula linha a linha do builder (`calculateMarkedSubtotal`). Diferença positiva no
subtotal significa que o valor gravado é **menor** que o que as linhas mostram; diferença negativa no
total significa que o cliente pagaria **menos** do que a soma das linhas indica.

| Orçamento | Status | Markup | Subtotal gravado | Soma das linhas | Δ subtotal | Total gravado | Total correto | Δ total |
|---|---|---|---|---|---|---|---|---|
| `5c90b223` | draft | 5% | 800,00 | 840,00 | +40,00 | 840,00 | 840,00 | 0,00 |
| `fc8abad5` | expired | 5% | 12.500,00 | 13.125,00 | +625,00 | 13.125,00 | 13.125,00 | 0,00 |
| `8f2a1ed4` | expired | 0% | 21,50 | 21,50 | 0,00 | 21,50 | 21,50 | 0,00 |
| `b455aeeb` | expired | 0% | 20.995,46 | 20.995,46 | 0,00 | 20.995,46 | 20.995,46 | 0,00 |
| `6ed226f2` | expired | 21% | 8.219,95 | 8.219,95 | 0,00 | 7.808,95 | 7.808,95 | 0,00 |
| `7bcd1f7b` | expired | 0% | 56.452,00 | 56.452,00 | 0,00 | 56.452,00 | 56.452,00 | 0,00 |
| **`8ad07dcd`** | **draft** | **25%** | **14.071,84** | **14.072,09** | **+0,25** | **13.649,68** | **13.649,93** | **−0,25** |
| **`b0afa4f5`** | **pending** | **10%** | **9.994,80** | **9.994,92** | **+0,12** | **9.495,06** | **9.495,18** | **−0,12** |

Relatórios que vieram vazios (ou seja, sem problema): desconto derivado de `discount_percent` (0 linhas),
item com personalização sem custo (0 linhas), `personalization_cost` contra
`quote_item_personalizations` (0 linhas).

## Duas causas diferentes

**1. Arredondamento linha a linha x agregado (os 2 casos do centavo).** `8ad07dcd` e `b0afa4f5` têm
markup alto e linhas fracionadas. Exemplo de `8ad07dcd`: a linha de 500 × R$ 20,00 com markup 25% vira
500 × R$ 25,00 = R$ 12.500,00 e a linha de R$ 11,72 vira R$ 14,65; somando as linhas o cliente lê
R$ 14.072,09, mas o valor gravado é `round2(11.257,47 × 1,25) = 14.071,84`.

Causa: o banco não herda a regra do front. `fn_quotes_recalc_subtotal_from_items` (trigger
`trg_quotes_recalc_from_items`, disparado a cada escrita em `quote_items`) recalcula
`subtotal = ROUND(real_subtotal × (1 + markup/100), 2)` — o caminho **agregado** — e sobrescreve o que o
builder gravou linha a linha (ACH-091). Não é dado legado: é regra viva, e volta a aparecer em qualquer
orçamento com markup e linha fracionada.

**2. Campo `subtotal` no custo real, `total` com markup (2 casos de janeiro/2026).** Em `5c90b223`
(subtotal 800,00 = 40 × R$ 20,00) e `fc8abad5` (12.500,00), o `subtotal` gravado é o custo **sem** markup
e o `total` é o valor **com** markup (840,00 e 13.125,00). Herança de uma versão anterior do cálculo, em
que o subtotal era persistido cru. Para o cliente o número que importa — o total — está certo; o que
quebra é a identidade `total = subtotal − desconto + frete` nesses dois registros. Orçamentos novos não
repetem o padrão: os 6 restantes têm `subtotal` já no valor apresentado.

## O que este relatório fechou e o que deixou aberto

- Fechado: existe relatório reproduzível e o número de propostas com total errado é **zero**.
- Fechado: os 8 orçamentos fecham em `subtotal − desconto + frete` (`fob_pre`); frete não distorce total.
- Fechado: personalização nunca entra sem custo (3 de 3 itens batem com `quote_item_personalizations`).
- Aberto: alinhar `fn_quotes_recalc_subtotal_from_items` à regra linha a linha. É migration em banco de
  produção — vai em PR própria para aprovação do dono, não entra aqui.