-- 20261206170000_calendario_product_count.sql
--
-- PROBLEMA — public.v_commemorative_dates_calendar.product_count devolve 0 nas
-- 45 datas comemorativas, apesar de public.product_commemorative_dates ter
-- 35.206 linhas (35.005 ativas, 7.421 produtos distintos).
--   Causa: a subquery conta public.variant_commemorative_dates, que tem 0 linhas:
--     (SELECT count(DISTINCT COALESCE(vcd.variant_id, vcd.product_id))
--        FROM variant_commemorative_dates vcd
--       WHERE vcd.commemorative_date_id = cd.id) AS product_count
--   Medido: select sum(product_count), count(*) filter (where product_count = 0)
--           from v_commemorative_dates_calendar -> soma 0, zeros 45 de 45,
--   enquanto a contagem real por data da 2.839 (Ano Novo), 6.299 (Dia do
--   Consumidor) e 1.917 (Dia Internacional da Mulher).
--
-- Esta migration troca SOMENTE essa subquery. As 16 colunas, a ordem, o filtro
-- is_active, o ORDER BY e a opcao security_invoker = true seguem iguais — a
-- opcao e repetida de proposito, porque CREATE OR REPLACE VIEW sem WITH
-- descartaria o security_invoker e abriria a view com os direitos do owner.
CREATE OR REPLACE VIEW public.v_commemorative_dates_calendar
WITH (security_invoker = true) AS
 SELECT id,
    name,
    slug,
    date_day,
    date_month,
    is_fixed_date,
    variable_date_rule,
    category,
    target_audience,
    icon_name,
    color_hex,
    campaign_start_days,
    is_featured,
        CASE
            WHEN is_fixed_date AND date_day IS NOT NULL THEN (lpad(date_day::text, 2, '0'::text) || '/'::text) || lpad(date_month::text, 2, '0'::text)
            ELSE variable_date_rule
        END AS formatted_date,
        CASE date_month
            WHEN 1 THEN 'Janeiro'::text
            WHEN 2 THEN 'Fevereiro'::text
            WHEN 3 THEN 'Março'::text
            WHEN 4 THEN 'Abril'::text
            WHEN 5 THEN 'Maio'::text
            WHEN 6 THEN 'Junho'::text
            WHEN 7 THEN 'Julho'::text
            WHEN 8 THEN 'Agosto'::text
            WHEN 9 THEN 'Setembro'::text
            WHEN 10 THEN 'Outubro'::text
            WHEN 11 THEN 'Novembro'::text
            WHEN 12 THEN 'Dezembro'::text
            ELSE NULL::text
        END AS month_name,
    -- FIX 20261206: era variant_commemorative_dates (0 linhas). O vinculo com dado
    -- e product_commemorative_dates (35.005 ativos).
    ( SELECT count(DISTINCT pcd.product_id) AS count
           FROM product_commemorative_dates pcd
          WHERE pcd.commemorative_date_id = cd.id
            AND pcd.is_active) AS product_count
   FROM commemorative_dates cd
  WHERE is_active = true
  ORDER BY date_month, date_day;

COMMENT ON VIEW public.v_commemorative_dates_calendar IS
  'Calendario de datas comemorativas ativas. product_count conta produtos ativos em product_commemorative_dates (corrigido em 06/12/2026; antes contava variant_commemorative_dates, vazia).';
