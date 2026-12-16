CREATE OR REPLACE FUNCTION public.fn_parse_peso_g(p_texto text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
           WHEN v IS NULL THEN NULL
           WHEN p_texto ~* '\d\s*kg' THEN round(v * 1000)::integer
           ELSE round(v)::integer
         END
    FROM (SELECT NULLIF(replace(regexp_replace(substring(p_texto FROM '\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?'), '\.(?=\d{3})', '', 'g'), ',', '.'), '')::numeric AS v) x;
$function$
