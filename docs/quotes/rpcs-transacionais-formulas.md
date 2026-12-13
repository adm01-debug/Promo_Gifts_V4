# Fórmulas das RPCs transacionais de orçamento

Referência do item 23 de `orcamentos-quotes`
(`docs/auditoria-planejado-nao-implementado-2026-11-28/revalidacao-2026-12-05/anexo-a-pendentes-p0-p1.md`).

Levantado contra o banco de produção em 2026-12-13 lendo `pg_proc.prosrc` — descreve a função
que roda hoje, não o texto da migration que a criou.

O relatório que usa estas fórmulas está em
[`relatorio-total-divergente.md`](./relatorio-total-divergente.md); o script que reproduz o
levantamento é `scripts/audit-quote-totals.sql`.

## 1. Fórmula canônica

```
fator              = 1 + clamp(negotiation_markup_percent, 0, 50) / 100

realSubtotal       = Σ (quantity × unit_price + Σ personalizations.total_cost)

subtotal           = markup > 0
                       ? Σ linha [ round2(unit_price × fator) × quantity
                                   + Σ round2(personalization.total_cost × fator) ]
                       : realSubtotal

discountAmount     = discount_percent > 0
                       ? round2(subtotal × discount_percent / 100)
                       : discount_amount

shippingValue      = shipping_type = 'fob_pre' ? max(0, shipping_cost) : 0

total              = round2(subtotal − discountAmount + shippingValue)

realDiscountPercent= realSubtotal > 0
                       ? round2((realSubtotal − (subtotal − discountAmount)) / realSubtotal × 100)
                       : 0
```

Fonte no front: `src/hooks/quotes/quoteHelpers.ts:62` (`calculateMarkedSubtotal`), `:76`
(`calculateQuoteTotals`), `:120` (linha do `total`). `round2`/`roundMoney`/`sumMoney` estão no
mesmo arquivo.

Regras que acompanham a fórmula:

- `discount_percent > 0` tem **prioridade** sobre `discount_amount` — os dois nunca valem juntos.
- Frete só entra no total em `fob_pre`; `cif`/`fob`/nulo não somam (FIX-E10).
- Markup acima de `MARKUP_MAX_PERCENT` (50) é recusado, não recortado em silêncio (BUG-NEW-03).
- Desconto maior que o subtotal é recusado (`validateDiscount`, `quoteHelpers.ts:50`).
- `NaN` em preço/quantidade levanta erro em vez de virar `0` (BUG-NAN-GUARD).

## 2. Quem aplica a fórmula dentro do banco

| Objeto | Papel na fórmula |
|---|---|
| `fn_quotes_recalc_subtotal_from_items` (trigger `trg_quotes_recalc_from_items` em `quote_items`) | recalcula `subtotal`, `discount_amount` e `total` do orçamento sempre que um item entra, muda ou sai. Pula `approved`/`converted`. **Usa o caminho agregado** (`ROUND(real_subtotal × (1 + markup/100), 2)`), não a soma por linha. |
| `fn_quotes_calc_real_values` (BEFORE em `quotes`) | grava `real_subtotal` e `real_discount_percent` a partir dos valores já apresentados. |
| `fn_quotes_validate_discount` / `fn_quotes_validate_discount_amount` (BEFORE em `quotes`) | bloqueia desconto acima do `seller_discount_limits.max_discount_percent` ou acima da alçada (`quote_discount_approval_threshold`) sem aprovação registrada. |
| `fn_deferred_quote_discount_integrity` (CONSTRAINT trigger DEFERRABLE em `quotes`, `quote_items` e `quote_item_personalizations`) | roda no fim da transação e chama `assert_quote_discount_integrity`: o desconto real tem de caber na alçada ou existir `discount_approval_requests` aprovado com percentual ≥ ao aplicado. |
| `increment_quote_version` (trigger `trg_quotes_version`) | sobe `version` a cada escrita — é a base do CAS das RPCs. |
| `fn_quote_assert_server_price` / `fn_quote_assert_personalization_price` | recusam item cujo `unit_price` ou custo de personalização diverge do preço vigente no servidor. |

## 3. RPCs transacionais

### `update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer)`

Caminho normal de gravação do builder.

- **Não recalcula**: `subtotal`, `total` e `discount_amount` são gravados com
  `coalesce((_quote_patch->>'...')::numeric, valor_atual)` — o número que o navegador calculou.
- Guardas: `_items` precisa ser array; `_expected_version` é obrigatório para chamada autenticada;
  se `version` do banco divergir, levanta `40001` ("Conflito de versão").
- Antes de escrever, valida preço de produto e de personalização contra o servidor.
- Itens: insert/update/delete em `quote_items` (incluindo `personalizations` em
  `quote_item_personalizations`) e `_removed_item_ids`.
- No fim, sobe `version` com CAS (`WHERE version = _current_version`) e devolve a linha atualizada.
- Efeito colateral: cada escrita de item aciona `trg_quotes_recalc_from_items`, que **sobrescreve**
  `subtotal`/`total` pelo caminho agregado (ver §5).

### `update_quote_with_discount_approval_transactional(_quote_id, _quote_patch, _items, _expected_version, _seller_notes)`

Wrapper: chama `update_quote_transactional` e, com o orçamento já salvo, chama
`request_discount_approval_transactional(_saved.id, _seller_notes)`; relê a linha e devolve.
É o caminho usado quando o vendedor salva um desconto que precisa de aprovação.

### `request_discount_approval_transactional(_quote_id, _seller_notes)`

Não calcula total. Congela uma fotografia para o aprovador: `requested_discount_percent` =
`quotes.real_discount_percent` vigente e a `version` do orçamento no momento do pedido.

### `respond_discount_approval_transactional(_request_id, _approved, _admin_notes, _expected_version)`

- `_expected_version` é **obrigatório** (`20261222110000_dar_expected_version_required.sql`): chamada
  sem versão leva `40001` antes de qualquer escrita.
- Retry idempotente: se a requisição já está respondida e a versão da resposta é `_expected_version + 1`,
  devolve sucesso sem reescrever; se a versão andou mais que isso, recusa.
- Não recalcula valores: apenas grava a resposta e libera (ou não) a aplicação do desconto.

### `create_kit_quote_transactional(...)`

Único caminho que **recalcula total no servidor**: `fn_kit_quote_assert_server_price` apura
`_server_total` somando linha a linha (preço do catálogo + personalização vigente × quantidade). Se o
total do payload divergir em centavos, a RPC sobrescreve `quotes.total` com o valor apurado.

### `convert_quote_to_order(...)`

Copia `subtotal`, `discount_amount`, `shipping_cost`, `shipping_type` e `total` do orçamento para o
pedido e os itens (`quantity`, `unit_price`, `subtotal`, `discount_amount`,
`personalization_cost`). **Não recalcula** — o pedido herda exatamente o que o cliente aprovou.

### `sign_quote_response` / `submit_quote_response` / `sign_quote_public`

Registram resposta, assinatura e trilha (nome, documento, hash, user agent). Não tocam em
`subtotal`, `discount_amount` nem `total`.

### `soft_delete_quote(_quote_id)`

Marca exclusão lógica; não altera valores.

## 4. Onde cada número nasce

| Coluna | Escrita por | Regra |
|---|---|---|
| `quote_items.subtotal` | builder / `update_quote_transactional` | `quantity × unit_price + personalization_cost` |
| `quote_items.personalization_cost` | builder | soma de `quote_item_personalizations.total_cost` (medido: 3/3 itens com personalização batem) |
| `quotes.real_subtotal` | `fn_quotes_calc_real_values` | soma dos itens, sem markup |
| `quotes.subtotal` | builder **e** `fn_quotes_recalc_subtotal_from_items` | markup aplicado (ver §5) |
| `quotes.discount_amount` | builder **e** trigger | derivado de `discount_percent` quando > 0 |
| `quotes.total` | builder **e** trigger | `subtotal − desconto + frete (fob_pre)` |
| `quotes.real_discount_percent` | `fn_quotes_calc_real_values` | desconto efetivo contra o custo real |

## 5. Divergência conhecida entre as duas implementações

O front soma o markup **linha a linha** (ACH-091, `quoteHelpers.ts:108-111`) porque o cliente vê as
linhas no PDF e o subtotal impresso precisa fechar com elas. O trigger
`fn_quotes_recalc_subtotal_from_items` ainda aplica o markup **sobre o agregado**. Resultado: toda
escrita de item reescreve `subtotal`/`total` pela regra antiga e reintroduz a diferença de centavos.

Medição em produção (2026-12-13): 8 orçamentos, **2 com total divergente** (−R$ 0,25 e −R$ 0,12 contra a
soma das linhas) e **0 enviados ao cliente**. Outros 2 têm apenas o campo `subtotal` no custo real
(herança de janeiro/2026), com `total` correto. Detalhe em
[`relatorio-total-divergente.md`](./relatorio-total-divergente.md).

O alinhamento do trigger é mudança de banco (migration) e por isso não entra neste documento.