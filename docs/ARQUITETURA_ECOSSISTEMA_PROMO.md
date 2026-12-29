# Arquitetura do ecossistema Promo Brindes

Documento único que consolida o papel de cada sistema, o que trafega entre eles e
quem é dono de cada dado. Antes disso a informação estava espalhada por quatro
repositórios (`docs/promo-champions/README.md`, `PLANO_PROMO_SUPPLY_SO_COMPRAS_
CATALOGO_NO_PROMO_GIFTS.md`, `PND-10-webhooks-erp.md` e os `contract.ts` de cada
edge function).

## 1. Quem é dono de cada dado (fonte única, o resto é espelho)

| Dado | Fonte única | Como o Promo Gifts acessa |
|---|---|---|
| Empresas e contatos (cliente, fornecedor, transportadora) | Singu — `pgxfvjmuubtbowutlide` | `crm-db-bridge` + `src/lib/crm-db.ts` |
| Colaboradores e cargos | Departamento Pessoal — `frjbfeamybqsejlvmqbl` | `dp-colaboradores-bridge` → `promo_colaboradores_publicos()` |
| Produtos, variações, cores, técnicas de personalização | **Promo Gifts V4** — `doufsxqlfjyuvxuezpln` | local (é a fonte) |

Nenhum outro sistema grava nesses dados: eles são espelhados por rotina. Duas
verdades sobre o mesmo fornecedor ou produto é regressão.

## 2. O ciclo comercial, ponta a ponta

```
Promo Gifts V4                Promo Champions V2.1         Promo Finance V2
(orçamento/PIM)               (CRM/vendas)                  (contas a receber)
      |                             |                              |
      |  quote.sent  ------------>  quotes_inbound                |
      |  (HMAC)                     |                              |
      |                             |  venda aprovada              |
      |                             |  fn_convert_quote_to_sale    |
      |                             |                              |
      |                             |  credito.solicitado -------> credito-analise
      |                             |  <------ credito.decidido (callback)
      |                             |  aplicar_decisao_credito
      |                             |                              |
      |                             |  supply-dispatch --------->  Promo Supply V2
      |                             |  (pedido aprovado)           (compras)
      |                             |                              |
      |                             |  <------ receive-design-sync  Promo Design V2
      |                             |            (arte/OS)           (criação)
```

### Gifts → Champions
- Emissor: `quote-sync-promo-champions` (edge) chamado pela tela do orçamento
  (`src/pages/quotes/quote-view/QuotePromoChampionsSync.ts`), envelope
  `{ event, correlation_key, payload }` assinado com `PROMO_CHAMPIONS_WEBHOOK_SECRET`.
- Receptor: `receive-quote-sync` no Champions. Grava `quotes_inbound`, deduplica em
  `webhook_inbound_dedupe`, audita em `webhook_inbound_log`.
- **Resposta do cliente:** `notify-quote-client-response` publica
  `quote.approved` / `quote.rejected` logo após o cliente responder ao link
  público (`/aprovacao/:token`) — mesmo contrato HMAC.

### Champions → Supply
- `supply-dispatch` monta `{ event, correlation_key, payload }`, assina com
  `PROMO_CHAMPIONS_WEBHOOK_SECRET` do lado do Supply e envia para `receive-os-sync`.
- O Supply aceita duas origens: **Promo Design** (ordem de serviço) e **Promo
  Champions** (pedido aprovado). Idempotência por `os_id`.

### Design → Champions / Supply
- Fila `integration_queue` (UNIQUE por entidade+evento+destino), drenada por
  `integration-dispatcher` com `DESTINATIONS = ["champions", "fast_gravacoes", "supply"]`.
- Trigger `tg_os_integration_enqueue`: `design.created/updated → champions`;
  `os.closed` e `os.completed → fast_gravacoes + supply`. A OS fecha o pedido.

### Finance → Champions
- `credito-analise` analisa a primeira venda e devolve por
  `CHAMPIONS_CREDITO_CALLBACK_URL` + segredo, com `reenviar_callback` para reenvio.
  O Champions aplica via `aplicar_decisao_credito` (`orders.credit_status`).

## 3. Fronteira PIM × compras
O Supply **não** mantém catálogo próprio. Ele lê o catálogo do Gifts em somente
leitura por `pim_product_id` / `pim_variant_id` e congela os dados fiscais no
momento da compra (`PLANO_PROMO_SUPPLY_SO_COMPRAS_CATALOGO_NO_PROMO_GIFTS.md`).
As tabelas `produtos`, `produto_fornecedores`, `xbz_*`, `spot_*` do Supply são legado
e devem morrer — não criar funcionalidade nova nelas.

## 4. Variáveis de ambiente dos contratos
| Segredo | Onde é lido |
|---|---|
| `PROMO_CHAMPIONS_WEBHOOK_SECRET` | Gifts (`quote-sync-promo-champions`, `notify-quote-client-response`) e Supply (`receive-os-sync`) |
| `PROMOGIFTS_WEBHOOK_SECRET` | Champions (`receive-quote-sync`) |
| `PROMO_DESIGN_WEBHOOK_SECRET` | Supply (`receive-os-sync`) |
| `CHAMPIONS_WEBHOOK_URL` / `CHAMPIONS_WEBHOOK_SECRET` | Design (`integration-dispatcher`) |
| `CHAMPIONS_CREDITO_CALLBACK_URL` / `_SECRET` | Finance (`credito-analise`) |

O segredo do Gifts e o do Champions precisam ter **o mesmo valor**: um assina, o
outro verifica.

## 5. Lacunas conhecidas
1. O Finance não tem entrada automática de venda vinda do Champions: `contas_receber`
   só é populado pelo `bitrix24-sync` e por lançamento manual. O caminho
   "venda aprovada → título a receber" precisa ser ligado.
2. `notify-v4-quote-status` (callback do Champions de volta ao Gifts) responde
   `200 callback disabled` e falha em silêncio.
3. A credencial de `quote-sync-promo-champions` já foi lida em escopo de módulo e
   está congelada no baseline do auditor; hoje é lida por requisição
   (`resolveCredential` dentro do handler).
