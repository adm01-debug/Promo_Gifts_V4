# Regras de negócio — Promo Brindes (Promo Gifts V4)

> **Fonte de verdade manual.** Regras que o código não torna óbvias ou que não aparecem
> automaticamente no snapshot do banco. Atualizar neste arquivo quando uma decisão de
> negócio mudar. Versionado em `main`; entra em `07-REGRAS-DE-NEGOCIO.md` via contexto.yml.
>
> Atualizado em: 2026-12-27. Cada regra das seções 2, 4, 5 e 6 foi conferida contra o código da
> `main` e o banco canônico nesse dia. Onde o código não faz o que o dono decidiu, o texto diz o que
> o código faz e marca **divergência: decisão do dono**. `pendente de aplicação` = a migration está
> na `main` e ainda não consta no ledger de produção.

---

## 1. O que o sistema faz e para quem

O Promo Gifts V4 é um catálogo B2B de brindes corporativos gerenciado pela Promo Brindes
(São Paulo/SP). Compradores corporativos (empresas clientes) pesquisam produtos no catálogo,
configuram brindes personalizados (personalização gráfica, embalagem, quantidade mínima) e
solicitam orçamentos. Vendedores/gestores da Promo Brindes recebem os pedidos, negociam
condições, aprovam e encaminham para produção. Fornecedores (suppliers) alimentam o catálogo
via ingestão automática de dados brutos (Asia Ingestion, pipeline Bronze → Silver → Gold).

---

## 2. Atores / perfis e o que cada um pode fazer

Os compradores (empresas clientes) não têm login no app: não existe papel `buyer` nem `seller`. O enum
`app_role` é `dev`, `supervisor`, `admin`, `manager`, `coordenador`, `agente`, `vendedor`; na tela,
`vendedor` e `agente` aparecem como "Agente" (`src/lib/roles.ts`).

| Grupo | Papéis | Pode | Prova |
|---|---|---|---|
| Vendedor | `vendedor`, `agente` | Ver e editar os orçamentos em que é vendedor, criador ou responsável, na própria organização | política `quotes_select_scope` (`supabase/baseline/20261224231000_baseline_schema.sql:128704`) |
| Supervisor ou acima | `supervisor`, `admin`, `manager`, `dev` | Ver os orçamentos da organização, decidir desconto, editar limites de desconto, aprovar desativação de produto | `is_supervisor_or_above` (`…baseline_schema.sql:74187`), `is_coord_or_above` (`:73910`) |
| **Administrador** | `admin`, `manager`, `dev`. **Supervisor não é administrador** | O que o banco reserva a `is_admin()`: configurações, segurança, webhooks, papéis | `supabase/migrations/20261224230000_is_admin_sem_supervisor.sql:35` |
| `dev` | topo | Telas técnicas (`DevRoute`), telemetria, chaves MCP | `supabase/functions/_shared/auth.ts` (`requireDev`) |
| `service_role` | edges e rotinas | Ignora RLS; nunca vai para o frontend | — |

- Telas administrativas exigem segundo fator (AAL2): `src/components/layout/AdminRoute.tsx:40`.
- **Divergência: tela × regra do supervisor.** `isAdmin`/`canManage` no frontend incluem supervisor
  (`src/lib/auth/auth-utils.ts:41`), então a tela oferece a ele ações que o banco recusa. Correção em
  revisão na PR #6052.
- **Divergência: `coordenador`.** O dono decidiu (14/12/2026) que o Coordenador Comercial aprova
  desconto; no banco de hoje `coordenador` não entra em `is_coord_or_above` e tem os direitos de
  vendedor. Correção em revisão na PR #6044.

---

## 3. Entidades principais e o que significam (glossário do negócio)

| Termo | Significa | Tabela/arquivo |
|---|---|---|
| **Product** | Item do catálogo com preço, descrição e categoria; unidade de venda para o comprador | `products` (schema public) |
| **ProductVariant** | Variação de um produto (cor, tamanho, material); cada variante tem precó e estoque próprios | `product_variants` |
| **Supplier** | Fornecedor do produto; pode ter vários produtos no catálogo | `suppliers` |
| **SupplierProductRaw** | Dado bruto do fornecedor antes da normalização (camada Bronze); ingerido via `asia-ingestion` | `supplier_products_raw` |
| **SupplierProductRawHistory** | Histórico particionado de `supplier_products_raw`; retido para auditoria de preço e disponibilidade | `supplier_products_raw_history` (particionada por mês) |
| **Quote** (orçamento) | Proposta montada pelo vendedor para um cliente; o status oficial de aprovação e pedido vem do Promo Champions | ver ciclo de vida §4 |
| **Magazine** | Catálogo visual gerado pelo vendedor com seleção de produtos para um cliente específico | `magazines`, `magazine_items`, `magazine_templates` |
| **PersonalizationTechnique** | Técnica de personalização gráfica (serigrafia, bordado, laser, etc.) aplicável ao produto | `personalization_techniques` |
| **CRM** | Sistema externo Bitrix24; integrado via edge function `crm-db-bridge` | `src/lib/crm-db.ts`, banco externo `pgxfvjmuubtbowutlide` |
| **PromoChampions** | Programa de fidelidade/desempenho para vendedores top; notificações via `quote-sync-promo-champions` | `quote-sync-promo-champions` edge function |

---

## 4. Ciclo de vida / estados e transições permitidas

### Orçamento (`quotes.status`)

Valores aceitos pelo banco (`valid_quote_status`, `…baseline_schema.sql:9250`): `draft`, `pending`,
`pending_approval`, `sent`, `viewed`, `approved`, `converted`, `rejected`, `expired`, `cancelled`.

Transições do usuário (`src/lib/quote-status-config.ts:120`, espelhadas no banco por
`fn_quotes_assert_status_transition`):

| De | Para |
|---|---|
| `draft` (rascunho) | `pending`, `pending_approval`, `sent`, `cancelled` |
| `pending_approval` (desconto aguardando gestor) | `draft`, `pending`, `cancelled` |
| `pending` | `draft`, `pending_approval`, `sent`, `expired`, `cancelled` |
| `sent`, `viewed` | `approved`, `rejected`, `viewed`, `pending`, `expired`, `cancelled` (menos para o próprio estado) |
| `rejected` | `draft`, `sent`, `cancelled` |
| `expired` | `draft`, `pending`, `sent`, `cancelled` |
| `approved` | `converted` |
| `converted`, `cancelled` | nenhuma |

- **Aprovação, recusa e pedido só no Promo Champions** (decisão do dono, 13/12/2026). O Gifts não grava
  `approved`, `rejected` nem `converted`: a tela bloqueia (`src/lib/quotes/champions-ownership.ts:17`) e
  o banco recusa, salvo o retorno do Champions
  (`supabase/migrations/20261224190000_trava_status_champions_em_quotes.sql:50`).
- Orçamento `approved` ou `converted` é imutável para o usuário (`fn_quotes_enforce_immutability`).
- Vencimento: a rotina diária `daily-expire-quotes` marca `expired` o que passou de `valid_until`,
  exceto `draft`, `rejected`, `converted`, `cancelled` (`fn_expire_overdue_quotes`,
  `…baseline_schema.sql:27459`).
- Rascunho é salvo sozinho; não há botão "Salvar Alterações" em rascunho
  (`scripts/check-no-salvar-alteracoes-draft.mjs`).

### Produto

- `is_active = true`: aparece no catálogo. Inativo ou excluído logicamente só é lido por supervisor ou
  acima (política `products_authenticated_read`).
- **Sem estoque continua no site.** Estoque zerado marca `is_stockout`, nunca desativa o produto; o
  filtro "em estoque" começa desligado (`src/components/filters/filter-panel/types.ts:99`;
  `supabase/migrations/20261209070000_portao_publicacao_produto_novo.sql:15`).
- **Desativar só com aprovação de uma pessoa.** A tela cria um pedido e o produto segue ativo
  (`src/components/admin/ProductsManager.tsx:488`); o banco desfaz a desativação sem aprovação
  (`supabase/migrations/20261209030000_desativacao_so_com_aprovacao_humana.sql:9`); a aprovação é em
  `/admin/descontinuados` (`fn_approve_product_deactivation`, `…baseline_schema.sql:15298`), por
  supervisor ou acima.
- Produto novo sem imagem ou preço nasce em espera de publicação (mesma migration do portão).

### Ingestão de dados (pipeline Bronze → Silver → Gold)

```
Fornecedor Asia → supplier_products_raw (Bronze) → normalização (Silver) → products/product_variants (Gold)
```

- Bronze: dado bruto, sem validação. Histórico em `supplier_products_raw_history` (particionado por mês).
- **ALERTA CRÍTICO**: `supplier_products_raw_history` não tem partições criadas além de dez/2026 —
  pipeline **para em 2027-01-01** se as partições de 2027 não forem criadas antes de 2026-12-15.
  Ver item E016 do plano de melhorias. **Requer aprovação do PO (DDL em produção)**.

---

## 5. Regras de cálculo

### Preço

- O banco não tem `products.price`: há `sale_price`, `cost_price` e `suggested_price`. Na interface,
  `Product.price` é preenchido com `products.sale_price` (`src/hooks/products/useSimilarProducts.ts:53`).
  Não renomear `price`/`sale_price` (REGRA #2, Gate 1.1).
- Não existe "preço de tabela" separado, então não há trava `sale_price < price × 0,70`.
- Dinheiro é calculado e exibido **com centavos**: arredondamento em 2 casas
  (`src/logic/quotes/calculations.ts:15`), formato BRL com 2 casas (`src/lib/format.ts:8`).
- **Total da proposta** (`calculateQuoteTotals`, `src/hooks/quotes/quoteHelpers.ts`). O arredondamento é **por
  linha** quando há margem de negociação:
  `subtotal = Σ [ arred(preço unitário × (1 + margem)) × quantidade + Σ arred(gravação × (1 + margem)) ]`;
  `total = arred(subtotal − desconto + frete)`, com frete só no tipo `fob_pre`.
  Exemplo: 7 × R$ 1,01 com 13% → unitário R$ 1,14 → linha R$ 7,98 (arredondar só a soma daria R$ 7,99).
  O gatilho do banco (`fn_quotes_recalc_subtotal_from_items`) ainda arredonda uma vez só, na soma; a correção
  está na PR #6065, ainda não aplicada.
- Custo de produto é informação restrita a supervisor ou acima.
- Depois de o item estar no orçamento, só supervisor ou acima troca o preço unitário
  (`prevent_non_admin_quote_item_price_change`, `…baseline_schema.sql:78505`).

### Desconto (orçamento)

- Há duas alçadas por vendedor em `seller_discount_limits`, mais uma opcional em reais
  (`approval_required_above_amount`). Supervisor ou acima não tem limite.
- O que conta é o **desconto real**, já descontada a margem de negociação (0 a 50%,
  `supabase/migrations/20260417002650_32b39205-15c0-414a-806d-a6559212727d.sql:59`), calculado no
  servidor (`fn_quotes_calc_real_values`, `…baseline_schema.sql:46951`).
- Até `max_discount_percent`: o vendedor salva sozinho. Acima: o orçamento vai para `pending_approval` e
  precisa de decisão (`fn_quotes_validate_discount`, `…baseline_schema.sql:47198`; por valor,
  `:47311`). Sem limite cadastrado, o desconto é recusado. Vendedor novo nasce com 0%
  (`fn_ensure_seller_discount_limit`, `:27191`).
- **Quem decide:** `supervisor`, `admin`, `manager` ou `dev` (`respond_discount_approval_transactional`,
  `…baseline_schema.sql:80823`). A aprovação vale 30 dias e cai se o orçamento mudar.
- **Divergência: decisão do dono × produção.** Decidido em 14 e 15/12/2026: padrão geral de 10% com
  exceção por vendedor e aprovação **sem teto**. Em produção não há padrão geral (pendente de aplicação:
  `supabase/migrations/20270103100000_regras_comerciais_do_orcamento.sql`), e a tela ainda bloqueia
  acima de `approval_required_above` mesmo com aprovação
  (`src/hooks/quotes/discount-approval-guard.ts:19`); o banco trata esse campo só como exigência de
  aprovação.
- Não existem alçadas fixas de 15%/30% nem aprovação registrada no CRM.

### Validade da proposta

- **7 dias corridos.** O vendedor pode reduzir, nunca aumentar (`src/lib/quotes/validity.ts:10` e `:24`).
- A trava no banco (`fn_quotes_max_validity`, migration `20270103100000`, linha 137 em diante) está
  pendente de aplicação.

### Pedido mínimo (valor)

- Regra na `main`: R$ 3.500, sobre a mercadoria com desconto e sem frete; modo `avisar` (nada trava) ou
  `bloquear` (só a gestão envia abaixo do mínimo) — migration `20270103100000`, linhas 17 e 241;
  **pendente de aplicação**. O que deve acontecer abaixo do mínimo: **decisão do dono**.
- Aviso de margem (venda abaixo de 2× o custo) para quem aprova desconto, sem travar
  (`quote_margin_alert`, mesma migration, linha 303): pendente de aplicação.

### Quantidade mínima por produto

- Mínimo = `products.min_order_quantity`, senão o da categoria, senão 1 (`vw_products_min_quantity`,
  `supabase/migrations/20261108030100_ft079_view_products_min_quantity.sql:15`).
- A tela inicia o item no mínimo e bloqueia o envio abaixo dele
  (`src/hooks/quotes/useQuoteBuilderState.ts:725`). O banco recusa a **inclusão** do item abaixo do
  mínimo, inclusive em rascunho (`supabase/migrations/20261210003000_quote_items_assert_moq.sql:44`);
  componente de kit é validado pela quantidade total da linha.

### Frete e prazo

- Cotação pela edge `freight-quote` ou informado pelo vendedor.
- Não há prazo mínimo de entrega (15 ou 7 dias úteis) no código: **decisão do dono** se deve existir.

---

## 6. Prazos, limites e quotas

| Regra | Valor | Fonte |
|---|---|---|
| Validade da proposta | 7 dias, só reduz | `src/lib/quotes/validity.ts:10` |
| Aprovação de desconto | vale 30 dias | `respond_discount_approval_transactional` |
| Expirar proposta enviada sem resposta em 30 dias | **não existe no código**; vale `valid_until` | divergência: decisão do dono |
| Expirar rascunho após 90 dias | **não existe no código** (rascunho fica fora da rotina) | divergência: decisão do dono |
| Link público de magazine | **removido** (decisão do dono, 27/12/2026); ver regra 9 | `src/routes/public-routes.tsx` |
| Partições de `supplier_products_raw_history` | criadas até `p2027_12`; criar 2028 antes de dez/2027 | banco canônico |
| Rotação de `PGPASSWORD` e segredos `service_role` | A cada 6 meses | SEGREDOS.md |
| Rate limit E2E cleanup | `E2E_CLEANUP_RATE_LIMIT_MAX` e `E2E_CLEANUP_RATE_LIMIT_WINDOW_SECONDS` | edge `e2e-cleanup` |
| SCHEMA_REFERENCE revalidação | Máximo 30 dias entre regerações | Auditoria |

---

## 7. Integrações: o que entra, o que sai, o que acontece se falhar

| Sistema | Direção | O que flui | Falha |
|---|---|---|---|
| **Promo Champions** | Saída e retorno | Orçamento espelhado (`quote-sync-promo-champions`); aprovação, recusa e pedido voltam por `receive-crm-callback` | Reprocesso manual em `crm-callback-reprocess` |
| **Asia Ingestion** | Entrada (Bronze) | Produtos brutos de fornecedores asiáticos via `ASIA_BASE_URL` | Falha registrada em cron log; pipeline Bronze pausa; Gold não atualiza |
| **Supabase CRM externo** (`pgxfvjmuubtbowutlide`) | Leitura; gravação recusada a vendedor e coordenador, e exige segundo fator | Dados de clientes para o app via `crm-db-bridge` | Edge retorna 500; front exibe erro de carregamento do CRM |
| **Turnstile (Cloudflare)** | Entrada | Verificação de robô em `check-login`, ativa quando a chave está configurada | Ver `supabase/functions/check-login/index.ts` |
| **Vercel** | Deploy | Build do front a cada push em `main` | Deploy falha; produção continua servindo versão anterior |
| **GitHub Actions / Supabase Edge** | Deploy | Edge functions só por `deploy-edge-functions.yml`, disparado à mão (não há deploy no merge) | Sem rollback automático; voltar versão = republicar o código anterior |
| **PostgREST (Supabase)** | Interna | Consultas REST do front e dos testes E2E via PostgREST | Cold-start no CI ultrapassa 150s; testes E2E que chamam PostgREST devem usar `waitForFunction` com timeout ≥ 240s (PR #3072, 2026-11-05) |

---

## 8. Exceções comerciais e decisões já tomadas (o que NÃO mudar e por quê)

1. **`price` e `sale_price` em `Product`** — campos críticos da interface; Gate 1.1 bloqueia remoção.
   Renomear exige PR com atualização de todos os usos. Histórico: Lovable já reverteu `price→sale_price`
   silenciosamente causando erro em produção.

2. **ID do banco oficial: `doufsxqlfjyuvxuezpln`** — Gate 0 bloqueia qualquer uso de `pqpdolkaeqlyzpdpbizo`
   (banco legado). Não alterar `CURRENT_PROJECT_ID` em `src/integrations/supabase/client.ts`.

3. **Projeto Vercel `prj_9UfugNYCuboH2R0XB04Jv8PpjDpZ`** — âncora em `.vercel/project.json`. Criar
   novo projeto Vercel cria deploy duplo (incidente 2026-09-15). Não deletar nem sobrescrever.

4. **Tabelas obrigatórias em `types.ts`**: `personalization_techniques`, `products`, `product_variants`,
   `suppliers`, `supplier_products_raw`, `magazines`, `magazine_items`, `magazine_templates`.
   Regen de types sem essas tabelas já causou erros em produção (Gate 1.2 bloqueia).

5. **contexto.yml não usa `SUPABASE_ACCESS_TOKEN` nem `SUPABASE_SERVICE_ROLE_KEY`** — Gate E89.
   O cron de 10 min colidiria com crons privilegiados. Acesso ao banco feito via PG* com sessão
   read-only e URI vazia (`SUPABASE_DB_URL=\'postgresql://\'`).

6. **DDL fora do fluxo de migration proibido** — REGRA #8 do CLAUDE.md. O incidente de 2026-10-13
   (8 `cron.alter_job` via MCP) causou drift silencioso que não foi detectado pelo detector semanal.
   Toda DDL nasce como arquivo em `supabase/migrations/` com header `-- Rollback:`.

7. **Merge em `main` = deploy do front em produção** (Vercel). Edge function e migration têm disparo próprio.
   Não mergear sem CI verde ("Gate Final - Deploy Ready").

8. **Lovable (`gpt-engineer-app[bot]`) commita direto em `main`** — após cada commit do bot,
   rodar `validate-supabase-config.mjs` (Gate 0) e `check-product-type-fields.mjs` (Gate 1.1).

9. **Material ao cliente não sai do Gifts por link público; sai por Promo Champions e Zapp**
   (decisão do dono, 27/12/2026). Por isso não existem página de aprovação de orçamento, página de kit
   por token nem atalho de contato comercial no montador. A mesma regra vale para revista, coleção,
   favoritos e comparação: não há link público nem link por cliente. A revista é "Finalizada" e vai
   ao cliente em PDF por "Enviar PDF ao cliente". Endereço antigo mostra só o aviso. Não recriar.

---

## 9. Dúvidas em aberto

| Dúvida | Impacto | Prioridade |
|---|---|---|
| Expirar orçamento enviado sem resposta, rascunho e link de magazine (§6)? | Hoje só `valid_until` expira orçamento | Média |
| Existe comissão por venda para o vendedor? Como é calculada? | Implementar dashboard de comissões se existir | Alta |
| Quais são os critérios de qualificação para PromoChampions? | Regras do programa de fidelidade de vendedores | Alta |
| `deploy-vercel.yml` existe e o secret `VERCEL_TOKEN` não está configurado no GitHub | Deploy Vercel manual não funciona | Alta |
