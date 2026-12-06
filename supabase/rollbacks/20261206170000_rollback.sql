-- Rollback de 20261206170000_calendario_product_count
-- Devolve product_count a subquery anterior (variant_commemorative_dates, vazia),
-- ou seja: product_count volta a ser 0 nas 45 datas. Era o estado de producao
-- ate 06/12/2026.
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
    ( SELECT count(DISTINCT COALESCE(vcd.variant_id, vcd.product_id)) AS count
           FROM variant_commemorative_dates vcd
          WHERE vcd.commemorative_date_id = cd.id) AS product_count
   FROM commemorative_dates cd
  WHERE is_active = true
  ORDER BY date_month, date_day;
