# Lote 2/3 do banco do or?amento ? arquivado, n?o aplicar

Sobra das 27 migrations do banco do or?amento que s? existiam no disco. Medidas com
`falta_de_verdade.py` e `compara-funcoes.py` contra a produ??o (projeto `doufsxqlfjyuvxuezpln`).

Estes dois arquivos ficam guardados aqui, com o rollback ao lado, e **n?o v?o para `supabase/migrations`**.
Aplicar uma migration ? aplicar na produ??o.

## `20270103211000_segundo_fator_nas_acoes_sensiveis.sql`

**N?o entra: tranca pessoas.**

A vers?o nova de `require_mfa_for_role()` troca a consulta ? sess?o (`public.current_aal() = 'aal2'`) por
`auth.jwt() ->> 'aal'`, e a exce??o de quem ainda n?o cadastrou o fator passa a valer s? de verdade quando a
pessoa tem fator verificado. Tamb?m p?e `dev` e `coordenador` na regra, que hoje n?o os inclui.

Medido na produ??o em 31/12/2026: 6 pessoas na gest?o, 3 em `mfa_exemptions`, 1 com fator verificado.
**2 pessoas da gest?o perderiam acesso** ?s a??es sens?veis (grava??o, desconto, regra comercial).

O que precisa acontecer antes de isso entrar: todo mundo da gest?o com segundo fator cadastrado, ou a
exce??o continuar valendo para quem n?o tem fator.

## `20270103214000_preco_livre_pede_aprovacao.sql`

**N?o entra: muda a f?rmula do hash do or?amento.**

O `compara-funcoes` mostra que a migration **remove 72 linhas** de 6 fun??es, entre elas
`compute_quote_snapshot_hash(_quote_id uuid)` ? a fun??o que calcula o hash de conflito do or?amento ? e
`assert_quote_discount_integrity`, `request_discount_approval_transactional`,
`notify_discount_approval_request`, `fn_quote_items_assert_moq`.

Decis?o do coordenador (mural, linha 9624): a f?rmula do hash do or?amento **n?o muda**.

## Como retomar

Se algum dia for aplicar: primeiro reescrever a migration para que ela mude s? o que precisa (o pre?o livre
passando a pedir aprova??o) e **n?o** redefina `compute_quote_snapshot_hash`, `assert_quote_discount_integrity`
nem as demais fun??es. Depois medir de novo com `compara-funcoes.py` at? dar "nada some".
