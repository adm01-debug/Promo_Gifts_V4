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
- ~~`handleSyncBitrix` e `syncQuoteToBitrix` **não foram apagados**~~ — **atualizado em
  24/12/2026:** foram removidos do repositório. `quote-view/QuoteBitrixSync.ts` não
  existe mais (`git cat-file -e origin/main:src/pages/quotes/quote-view/QuoteBitrixSync.ts`
  falha), `handleSyncBitrix` e `syncQuoteToBitrix` não têm nenhuma ocorrência em
  `src/` nem em `supabase/functions/`. A tabela do §1 continua valendo como
  **retrato do início da migração**; o estado de hoje está no §3.

## 3. Estado de cada etapa (medido na `main` em 24/12/2026)

> Recontagem de 24/12/2026. A medição original era de 21/12/2026. O que mudou
> desde então: as PRs #5699 e #5700 foram absorvidas pela **#5764** (o
> descomissionamento inteiro numa PR só), e os gates de CI que as barravam
> foram corrigidos em PRs próprias (#5764 para o ratchet de file-size, #5766
> para o catálogo de referências PostgREST).

> **Remedido em 24/12/2026 (pós-rebase `6c029e60cd`):** E5 está **completo** —
> `bitrix-sync`, `sync-quote-bitrix` e `quote-sync` não existem mais em
> `supabase/functions/`; só sobrevive `quote-sync-promo-champions`, que é o
> substituto. E3/E4 passam a **feito** pela #5792 — o que resta de `BITRIX24_*`
> é a **chave do cofre**, não a tela.
>
> `quotes.synced_to_bitrix` **não é resíduo a apagar**: `20261221120000_crm_deals_quote_sync.sql:315`
> documenta que a coluna é *"mantida como espelho de 'sincronizado com o CRM'"* e é
> escrita pela `fn_sync_quote_to_crm` do **CRM interno**, não pelo Bitrix. A fonte
> nova é `quotes.crm_deal_id` + `crm_synced_at`. Há **93 referências** a
> `synced_to_bitrix` e 54 a `bitrix_id` no código: removê-las seria DDL destrutivo
> com perda funcional zero ganho. Ficam.

| Etapa | O que | Estado | Evidência |
|---|---|---|---|
| E1 | Aba de conexão do **Promo Champions** no `/admin/conexoes` | ✅ feito | `src/components/admin/connections/PromoChampionsTab.tsx` existe e está roteada em `AdminConexoesPage.tsx` (montagem da aba + `connections-hub` da página) |
| E2 | Teste de conexão do Champions no lugar do Bitrix | ✅ feito | `supabase/functions/_shared/connection-test-runner.ts` trata `promo_champions`; `connection-tester/index.ts` repassa o tipo |
<<<<<<< HEAD
| E3 | Remover `BITRIX24_*` de `ALLOWED_SECRETS`, da UI e dos validadores | 🟡 em PR | **#5764** (`feat/consolida-3-duplicatas-261224-0515`, absorveu a #5699 e a #5744) — remove de `connections/secretWhitelist.ts`, `secrets-manager/index.ts` e apaga `Bitrix24Tab.tsx`. Na `main` de hoje `Bitrix24Tab.tsx` **ainda existe e ainda é montada** em `AdminConexoesPage.tsx` |
| E4 | Remover CSP `*.bitrix24.com(.br)` de `vercel.json`/`public/_headers` | 🟡 em PR | **#5764** — mesma PR. Na `main` de hoje `connect-src` ainda tem `https://*.bitrix24.com.br https://*.bitrix24.com` em `public/_headers:24` e `vercel.json:135` |
=======
| E3 | Remover `BITRIX24_*` **da UI de configuração** (aba do `/admin/conexoes`) | ✅ feito | #5792 — `TabsTrigger`/`TabsContent` `bitrix24` e `Bitrix24Tab.tsx` (196 linhas, órfão, sem teste) removidos. A **chave** `bitrix24` em `keysValidationGroups.ts`/`secretValidators.ts` foi preservada de propósito: o secret ainda existe no banco e apagar a validação quebraria a tela de conexões |
| E4 | Remover CSP `*.bitrix24.com(.br)` de `vercel.json`/`public/_headers` | ✅ feito | #5792 — `connect-src` sem os 2 hosts nos dois arquivos (que devem espelhar um ao outro); `grep bitrix24` = 0 em ambos |
>>>>>>> origin/main
| E5 | Remover `sync-quote-bitrix`, `quote-sync`/`testWebhookConnection` e `bitrix-sync` | ✅ feito | as três funções **não existem mais** em `supabase/functions/`; `QuoteCrmSync.ts` registra a troca pelo CRM interno |
| E6 | Congelar `bitrix_clients`/`bitrix_deals`/`bitrix_sync_logs` (RLS: sem escrita) | 🟡 em PR | **#5828** ? `20261227155000_bitrix_tabelas_congeladas.sql` + rollback, **ainda nao na `main`** (conferido em 25/12: `ls supabase/migrations/ | grep bitrix_tabelas_congeladas` devolve 0). A versao `20261227120000` que a #5764 trazia tem o **corpo identico** a da #5828 e nao foi resgatada; vale a numeracao da #5828, que nao colide. A parte de E3/E4 segue na #5764. **Em produção essas tabelas não existem** (`information_schema.tables` com `bitrix%` retornou 0 linhas em 21/12), então a migration é inócua lá e só protege ambientes que ainda as tenham |
| E7 | Conferir dado: todo orçamento `synced_to_bitrix=true` tem par no Champions | ✅ feito (leitura em produção, 21/12/2026) | `quotes`: 8 linhas, **0** com `synced_to_bitrix=true`. Nada a migrar |
| E8 | Webhook de produto resolver categoria **sem** `categories.bitrix_id` | 🟡 em PR | **#5703** — `_shared/resolve-category.ts` + `category_external_aliases`; antes o webhook só sabia achar a categoria pelo id numérico do Bitrix. Gate 1.3 estava vermelho por falso positivo do catálogo de referências; corrigido na **#5766** |
| E9 | Negócio no CRM **sem** orçamento (o "deal avulso" do Bitrix) | 🟡 em PR | branch `claude/feat-crm-negocio-sem-orcamento-261224-0700` — `crm_deals.quote_id` aceita nulo com `source='manual'`, RPC `fn_create_crm_deal` e botão "Novo negócio" em `/crm/negocios`; apagar o orçamento não apaga mais o negócio (`ON DELETE SET NULL`) |

A E9 não existia no plano original: apareceu ao conferir o que o vendedor fazia no Bitrix e não tinha equivalente aqui — abrir negócio de prospecção, indicação ou renovação sem passar por orçamento. Sem ela, o funil próprio só aceitava negócio nascido de proposta.

A E8 não existia no plano original: apareceu na E7, ao rastrear quem ainda lê uma coluna `bitrix_*`.
Era uma **dependência viva** — produto novo enviado por outro emissor sem o id do Bitrix era rejeitado.

### Ordem de entrada (medida em 24/12/2026)

```
#5764 (baseline do ratchet) ─┐
                             ├─→ #5764 (E3/E4/E6)  ─→ main
#5766 (catálogo PostgREST) ──┤
                             └─→ #5703 (E8)        ─→ main
```

- **#5764** e **#5766** são só de gate de CI: não mudam comportamento de produto.
- **#5764** remove superfície (a aba `Bitrix24Tab`) e congela tabelas — é DDL.
- **#5703** é a única com dependência de comportamento: sem ela, produto novo que
  não venha do Bitrix é rejeitado por falta de categoria.
- Fora do Gifts, a última saída por Bitrix do ecossistema é
  `zapp.fn_send_bitrix_alert` no `Zapp_Web_V3` (PR #1681, também DDL).

## 4. Colunas `bitrix_*` que continuam existindo

Medido em produção em 21/12/2026. Nenhuma é lida pela interface; são legado de sincronização.

| Coluna | Linhas preenchidas | Quem lê |
|---|---|---|
| `products.bitrix_product_id` | 6.080 | ninguém (só fixtures de teste) |
| `product_variants.bitrix_product_id` | 16.329 | `useExternalVariantStock.ts` seleciona, mas não usa o valor |
| `categories.bitrix_id` | 434 | **só** `product-webhook` (deixa de depender na #5703) |
| `profiles.bitrix_id` | 8 | `anonymize-user` (zera o campo ao anonimizar) |
| `quote_items.bitrix_product_id` | 3 | ninguém |
| `quotes.bitrix_quote_id`/`bitrix_deal_id`/`synced_to_bitrix` | 0 marcados | `QuotesStatusChips.tsx` (só para exibir status legado) |

Não são removidas agora: apagar coluna é DDL destrutivo e não há ganho funcional. Ficam registradas para a
limpeza final, quando a #5703 estiver em produção e ninguém mais precisar do rastro.
