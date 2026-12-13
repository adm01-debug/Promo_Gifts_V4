--
-- Auditoria dos totais de orçamento (item 24 de `orcamentos-quotes`)
--
-- Responde: quantos orçamentos têm subtotal/total fora da regra do builder e
-- quantas propostas chegaram ao cliente com número errado? Somente leitura.
--
-- Como rodar:
--   psql "$SUPABASE_DB_URL" -f scripts/audit-quote-totals.sql
--   # ou colar cada RELATÓRIO no Supabase SQL editor / read_query
--
-- Fórmula aplicada (espelho de src/hooks/quotes/quoteHelpers.ts:62-120):
--   fator              = 1 + clamp(negotiation_markup_percent, 0, 50) / 100
--   soma_das_linhas    = Σ linha [round2(unit_price × fator) × quantity + round2(pers.total_cost × fator)]
--   desconto           = discount_percent > 0 ? round2(subtotal × discount_percent / 100) : discount_amount
--   frete              = shipping_type = 'fob_pre' ? max(0, shipping_cost) : 0
--   total_correto      = round2(soma_das_linhas − desconto + frete)
--
-- "Enviado ao cliente" = status sent_to_client/approved/converted OU sent_at/last_sent_at/viewed_at
-- preenchidos OU view_count > 0. A regra de markup linha a linha é a mais recente (ACH-091); o
-- trigger do banco ainda usa o caminho agregado, então subtotal gravado antes dele pode estar no
-- padrão antigo — o que importa para o cliente é o TOTAL.
--
-- Resultado de referência (2026-12-13): 8 orçamentos, 4 com subtotal fora da regra atual,
-- 0 enviados ao cliente, exposição R$ 0,37 (0,25 + 0,12). Ver docs/quotes/relatorio-total-divergente.md.
--

-- =====================================================================
-- RELATÓRIO 1 — por orçamento: subtotal gravado x soma das linhas x total
-- =====================================================================
WITH fator AS (
  SELECT id,
         1 + GREATEST(0, LEAST(50, COALESCE(negotiation_markup_percent, 0))) / 100 AS fac
  FROM public.quotes
),
pers AS (
  SELECT quote_item_id, SUM(COALESCE(total_cost, 0)) AS total_cost
  FROM public.quote_item_personalizations
  GROUP BY quote_item_id
),
linhas AS (
  SELECT qi.quote_id,
         SUM(
           ROUND(qi.unit_price * f.fac, 2) * qi.quantity
           + COALESCE(ROUND(p.total_cost * f.fac, 2), 0)
         ) AS soma_linhas,
         SUM(qi.quantity * qi.unit_price + COALESCE(qi.personalization_cost, 0)) AS custo_real
  FROM public.quote_items qi
  JOIN fator f ON f.id = qi.quote_id
  LEFT JOIN pers p ON p.quote_item_id = qi.id
  GROUP BY qi.quote_id
)
SELECT q.id AS quote_id,
       q.status,
       q.negotiation_markup_percent AS markup_pct,
       q.subtotal AS subtotal_persistido,
       COALESCE(l.custo_real, 0) AS custo_real_dos_itens,
       COALESCE(l.soma_linhas, 0) AS soma_das_linhas,
       ROUND(COALESCE(l.soma_linhas, 0) - q.subtotal, 2) AS diferenca_subtotal,
       q.discount_amount,
       q.shipping_type,
       q.shipping_cost,
       q.total AS total_persistido,
       ROUND(
         COALESCE(l.soma_linhas, 0) - q.discount_amount
         + CASE WHEN q.shipping_type = 'fob_pre'
                THEN GREATEST(0, COALESCE(q.shipping_cost, 0)) ELSE 0 END,
         2
       ) AS total_correto,
       ROUND(
         q.total - (
           COALESCE(l.soma_linhas, 0) - q.discount_amount
           + CASE WHEN q.shipping_type = 'fob_pre'
                  THEN GREATEST(0, COALESCE(q.shipping_cost, 0)) ELSE 0 END
         ),
         2
       ) AS diferenca_total,
       (q.sent_at IS NOT NULL OR q.last_sent_at IS NOT NULL
        OR q.viewed_at IS NOT NULL OR COALESCE(q.view_count, 0) > 0) AS link_aberto,
       q.sent_at, q.last_sent_at, q.viewed_at
FROM public.quotes q
LEFT JOIN linhas l ON l.quote_id = q.id
ORDER BY ABS(ROUND(COALESCE(l.soma_linhas, 0) - q.subtotal, 2)) DESC, q.created_at;

-- =====================================================================
-- RELATÓRIO 2 — total x (subtotal − desconto + frete) para o subtotal gravado
-- Esperado: vazio. Divergência aqui não é arredondamento, é total quebrado.
-- (Só faz sentido quando o subtotal gravado não está em markup, por isso exclui markup > 0.)
-- =====================================================================
SELECT q.id AS quote_id,
       q.status,
       q.subtotal,
       q.discount_amount,
       q.shipping_type,
       q.shipping_cost,
       q.total,
       ROUND(
         q.subtotal - q.discount_amount
         + CASE WHEN q.shipping_type = 'fob_pre'
                THEN GREATEST(0, COALESCE(q.shipping_cost, 0)) ELSE 0 END,
         2
       ) AS total_esperado
FROM public.quotes q
WHERE COALESCE(q.negotiation_markup_percent, 0) = 0
  AND ROUND(
        q.subtotal - q.discount_amount
        + CASE WHEN q.shipping_type = 'fob_pre'
               THEN GREATEST(0, COALESCE(q.shipping_cost, 0)) ELSE 0 END,
        2
      ) <> ROUND(q.total, 2)
ORDER BY q.created_at;

-- =====================================================================
-- RELATÓRIO 3 — desconto derivado x desconto gravado (discount_percent > 0)
-- Esperado: vazio. O banco deriva discount_amount de discount_percent.
-- =====================================================================
SELECT q.id AS quote_id,
       q.status,
       q.discount_percent,
       q.discount_amount,
       ROUND(q.subtotal * (q.discount_percent / 100.0), 2) AS discount_esperado
FROM public.quotes q
WHERE COALESCE(q.discount_percent, 0) > 0
  AND ROUND(q.subtotal * (q.discount_percent / 100.0), 2) <> ROUND(q.discount_amount, 2)
ORDER BY q.created_at;

-- =====================================================================
-- RELATÓRIO 4 — item com personalização sem custo (exposição financeira)
-- Esperado: vazio. Item marcado como personalizado precisa de custo gravado.
-- =====================================================================
SELECT qi.quote_id,
       qi.id AS quote_item_id,
       qi.product_name,
       qi.has_personalization,
       COALESCE(qi.personalization_cost, 0) AS personalization_cost,
       COALESCE(p.total_cost, 0) AS custo_em_quote_item_personalizations
FROM public.quote_items qi
LEFT JOIN (
  SELECT quote_item_id, SUM(COALESCE(total_cost, 0)) AS total_cost
  FROM public.quote_item_personalizations
  GROUP BY quote_item_id
) p ON p.quote_item_id = qi.id
WHERE qi.has_personalization IS TRUE
  AND COALESCE(qi.personalization_cost, 0) = 0
ORDER BY qi.quote_id;

-- =====================================================================
-- RELATÓRIO 5 — personalization_cost x soma de quote_item_personalizations
-- Esperado: vazio. Duas fontes do mesmo custo precisam concordar.
-- =====================================================================
SELECT qi.quote_id,
       qi.id AS quote_item_id,
       COALESCE(qi.personalization_cost, 0) AS personalization_cost,
       COALESCE(p.total_cost, 0) AS soma_personalizations
FROM public.quote_items qi
LEFT JOIN (
  SELECT quote_item_id, SUM(COALESCE(total_cost, 0)) AS total_cost
  FROM public.quote_item_personalizations
  GROUP BY quote_item_id
) p ON p.quote_item_id = qi.id
WHERE ROUND(COALESCE(qi.personalization_cost, 0), 2)
      <> ROUND(COALESCE(p.total_cost, 0), 2)
ORDER BY qi.quote_id;

-- =====================================================================
-- RELATÓRIO 6 — resumo do risco
-- enviados_ao_cliente_com_total_errado é o número que importa: proposta na mão do cliente
-- com total diferente da soma das linhas.
-- =====================================================================
WITH fator AS (
  SELECT id,
         1 + GREATEST(0, LEAST(50, COALESCE(negotiation_markup_percent, 0))) / 100 AS fac
  FROM public.quotes
),
pers AS (
  SELECT quote_item_id, SUM(COALESCE(total_cost, 0)) AS total_cost
  FROM public.quote_item_personalizations
  GROUP BY quote_item_id
),
linhas AS (
  SELECT qi.quote_id,
         SUM(
           ROUND(qi.unit_price * f.fac, 2) * qi.quantity
           + COALESCE(ROUND(p.total_cost * f.fac, 2), 0)
         ) AS soma_linhas
  FROM public.quote_items qi
  JOIN fator f ON f.id = qi.quote_id
  LEFT JOIN pers p ON p.quote_item_id = qi.id
  GROUP BY qi.quote_id
),
avaliados AS (
  SELECT q.id, q.status,
         q.sent_at, q.last_sent_at, q.viewed_at, q.view_count,
         ROUND(COALESCE(l.soma_linhas, 0) - q.subtotal, 2) AS dif_subtotal,
         ROUND(
           q.total - (
             COALESCE(l.soma_linhas, 0) - q.discount_amount
             + CASE WHEN q.shipping_type = 'fob_pre'
                    THEN GREATEST(0, COALESCE(q.shipping_cost, 0)) ELSE 0 END
           ),
           2
         ) AS dif_total
  FROM public.quotes q
  LEFT JOIN linhas l ON l.quote_id = q.id
),
divergentes AS (
  SELECT * FROM avaliados WHERE ABS(dif_subtotal) > 0 OR ABS(dif_total) > 0
)
SELECT (SELECT count(*) FROM public.quotes) AS orcamentos_total,
       (SELECT count(*) FROM public.quote_items) AS itens_total,
       (SELECT count(*) FROM divergentes) AS orcamentos_divergentes,
       (SELECT count(*) FROM divergentes
         WHERE ABS(dif_total) > 0) AS divergentes_no_total,
       (SELECT count(*) FROM divergentes
         WHERE ABS(dif_total) > 0
           AND (status IN ('sent_to_client', 'approved', 'converted')
                OR sent_at IS NOT NULL OR last_sent_at IS NOT NULL
                OR viewed_at IS NOT NULL OR COALESCE(view_count, 0) > 0))
         AS enviados_ao_cliente_com_total_errado,
       (SELECT COALESCE(SUM(ABS(dif_total)), 0) FROM divergentes) AS exposicao_total_reais;