# Lote 3 do banco do or?amento ? o que sobra das 27 migrations

## `20270103205700_conflito_de_versao_responde_409.sql` ? **segura, vai para a main**

Medida com `compara-funcoes.py` em produ??o: **nada some** (rc 0). Ela n?o redefine fun??o nenhuma; l? a
defini??o viva e troca o c?digo `40001` por `PT409`, que ? o que a API devolve como conflito (HTTP 409) em
vez de ficar repetindo a chamada. Tem guarda: se o texto mudou desde a revis?o, ela mesma recusa aplicar.

Saiu desta pasta e foi para `supabase/migrations/` na PR #6176.

## `20270103223000_item_fora_do_catalogo.sql` ? **N?O aplicar**

Medida com `compara-funcoes.py`: 19 linhas a menos em 6 fun??es do or?amento. Mas o motivo de barrar ? outro,
e ? pior: **ela depende de coisas que n?o existem na main**.

Colunas usadas e n?o encontradas em nenhuma migration da main:
`engraving_source`, `engraving_technique_group`, `engraving_reason`, `engraving_reason_text`,
`sourced_item_id`, `sourced_cost_id`, `supplier_engraved`.

Fun??es chamadas e n?o encontradas na main: `public.fn_item_fora_confirmacao(uuid)`,
`public.fn_preco_venda_do_item(...)`.

Ou seja: `create_quote_transactional`, `update_quote_transactional`, `convert_quote_to_order` e
`prevent_non_admin_quote_item_price_change` passariam a **gravar colunas que n?o existem** e a chamar fun??es
que n?o existem. O or?amento quebraria na hora de gravar.

## Como retomar

Esta migration ? a ?ltima camada de uma cadeia maior: primeiro precisam entrar as migrations que criam as
colunas de grava??o e de item fora do cat?logo, e as fun??es `fn_item_fora_*`. Depois medir de novo com
`compara-funcoes.py` at? dar "nada some", e s? ent?o aplicar esta.

O que cada uma das 6 fun??es faz, para quem for retomar:
- `convert_quote_to_order` ? bloqueia virar pedido enquanto Compras n?o confirmar o custo do item fora do cat?logo; leva a grava??o do fornecedor para o pedido
- `create_quote_transactional` ? passa a gravar grava??o e item fora do cat?logo na cria??o do or?amento
- `update_quote_transactional` ? o mesmo na edi??o, mais a mensagem de conflito em portugu?s certo e o c?digo PT409
- `prevent_non_admin_quote_item_price_change` ? deixa o pre?o do item fora do cat?logo e o de grava??o do fornecedor serem conferidos pelo servidor, em vez de bloqueados
