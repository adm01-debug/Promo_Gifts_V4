# Bitrix24 no Promo Gifts — mapa de dependências e substituição

Medido em **21/12/2026** sobre `origin/main` (`262c4a240d`). Objetivo do dono:
o Bitrix24 sai do ecossistema e cada peça passa a rodar em sistema próprio.
**Regra:** nada é desligado antes de o substituto estar implementado, testado e
com os dados conferidos.

Referências cruzadas: `docs/estado/11_INTEGRACOES.md` §13/§14/§20/§C/§D,
`~/projetos/Promo_Ecossistema/_fonte/capitulos/08-BITRIX24-DE-PARA.md` (de→para
oficial do ecossistema).

## 1. Dependências encontradas no Gifts

| # | Dependência | Onde | Está vivo? | Substituto |
|---|---|---|---|---|
| 1 | Botão/menu "Bitrix24" e "Sincronizar tudo" na tela do orçamento | `src/pages/quotes/QuoteViewPage.tsx` (split button + dropdown) | **Sim** — clique do vendedor | **Promo Champions** (`quote-sync-promo-champions`) |
| 2 | `handleSyncBitrix` / `handleSyncAll` (dois destinos) | `src/pages/quotes/quote-view/useQuoteViewData.ts` | **Sim** | destino único: Promo Champions |
| 3 | `syncQuoteToBitrix` + `handleSyncBitrix` (envia deal e grava `bitrix_quote_id`) | `quote-view/QuoteBitrixSync.ts`, `quote-view/QuoteActionHandlers.ts` | **Sim** | Promo Champions grava o orçamento (`external_quote_id`) e devolve o status pelo `receive-crm-callback` |
| 4 | Edge `sync-quote-bitrix` (n8n → Bitrix) | `supabase/functions/sync-quote-bitrix/` | Sim (HTTP público) | `quote-sync-promo-champions` |
| 5 | Edge `bitrix-sync` (REST direto: `crm.company.list/get`, `crm.deal.list/add/update`, `crm.deal.productrows.get`) | `supabase/functions/bitrix-sync/` | **Não** — zero chamadores, zero cron (11_INTEGRACOES §13) | nenhum (código morto, remoção em etapa própria) |
| 6 | Secrets `BITRIX24_WEBHOOK_URL/DOMAIN/USER_ID/TOKEN` (cofre + UI + validação + normalização) | `secrets-manager/index.ts:23-26`, `KeysValidationTab.tsx:106-121`, `Bitrix24Tab.tsx`, `secretWhitelist.ts:16-19`, `secretValidators.ts:110-135`, `secretNormalizers.ts:186-189`, `secretImpactMap.ts:89-121` | UI viva, **nenhum consumidor de negócio** (`BITRIX24_DOMAIN/USER_ID/TOKEN` não são lidos por ninguém) | remoção só depois da aba nova de conexão do Champions |
| 7 | Teste de conexão do Bitrix (`/crm.contact.fields.json`) | `_shared/connection-test-runner.ts:167-181,249` | Sim (aba Conexões) | ping do `receive-quote-webhook` do Champions |
| 8 | Campos `profiles.bitrix_id`, `quotes.bitrix_deal_id`, `quotes.bitrix_quote_id`, `quotes.synced_to_bitrix`, `quote_items.bitrix_product_id`, `companies.bitrix_id/bitrix_company_id`, `products.bitrix_product_id`, `categories.bitrix_id`… | schema (116 refs a `bitrix_clients`, 104 a `bitrix_product_id`) | colunas ficam (dado histórico); a UI do orçamento deixa de exigir | nenhum campo novo depende disso |
| 9 | `bitrix_clients` / `bitrix_deals` / `bitrix_sync_logs` (tabelas) | migrations + `bitrix-sync` | só o código morto escrevia | congeladas; não recebem escrita nova |
| 10 | CSP `*.bitrix24.com(.br)` | `vercel.json:106`, `public/_headers:24` | — | retirar junto com a remoção dos secrets (nada mais chama o domínio) |
| 11 | "CRM externo de entrada" (`receive-crm-callback`) | `supabase/functions/receive-crm-callback/` | Sim | **já é o caminho do Champions** (callback de status) — vira o único |
| 12 | n8n de orçamento (`N8N_QUOTE_WEBHOOK_URL`, `quote-sync`, `testWebhookConnection`) | `supabase/functions/quote-sync/`, `useQuotes.ts:342-380` | duplicata da #1/#4 | retirar da UI depois do Champions estável |

## 2. O que mudou nesta etapa (implementado e verificado)

- **Tela do orçamento:** o split button "Sincronizar tudo" + dropdown (Bitrix24 /
  Promo Champions) virou **um botão "Enviar ao CRM"**, com um destino só
  (`quote-sync-promo-champions`). Nenhuma tela nova oferece Bitrix24.
- **`handleSyncAll`** passou a chamar apenas o Champions, e não mais engole
  falha parcial ("sincronização parcial" com o Bitrix já enviado).
- **Guarda de status final:** o orçamento aprovado/recusado/convertido era
  recusado no caminho Bitrix; como agora só existe o Champions, a guarda passou
  para `handleSyncPromoChampions` (usa `CHAMPIONS_OWNED_QUOTE_STATUSES`, mesma
  fonte que a edge usa em `status_oficial_no_champions`).
- `handleSyncBitrix` e `syncQuoteToBitrix` **não foram apagados**: continuam no
  repositório com a sua suíte de testes, para a etapa de remoção definitiva
  (quando os secrets e o n8n também saírem). Nada os chama a partir da tela.

## 3. Pendências até o desligamento completo

| Etapa | O que | Por que não foi feito agora |
|---|---|---|
| E1 | Aba de conexão do **Promo Champions** no `/admin/conexoes` | `.github/workflows` + secrets = regra 8 (dono) |
| E2 | Teste de conexão do Champions substituindo o do Bitrix em `connection-test-runner.ts` | depende de E1 |
| E3 | Remover `BITRIX24_*` de `ALLOWED_SECRETS`, da UI e dos validadores | depois de E1/E2 |
| E4 | ~~Remover CSP `*.bitrix24.com(.br)` de `vercel.json`/`_headers`~~ | **Feito (PR #5683)** — `connect-src` sem `bitrix24.com(.br)` nos dois arquivos; `vercel.json` validado como JSON. Aguarda merge (regra 8). |
| E5 | Remover `sync-quote-bitrix`, `quote-sync`/`testWebhookConnection` e `bitrix-sync` | depois de confirmar no Champions que todo orçamento enviado tem par |
| E6 | Congelar `bitrix_clients`/`bitrix_deals`/`bitrix_sync_logs` (RLS: sem escrita) | é DDL → regra 8 |
| E7 | ~~Conferir dado: todo orçamento `synced_to_bitrix=true` tem par no Champions~~ | **Feito (2026-12-23)** — consulta de leitura no projeto `doufsxqlfjyuvxuezpln`: 8 orçamentos, **0** com `synced_to_bitrix=true`, **0** com `crm_deal_id`. Nenhum órfão a migrar. |
