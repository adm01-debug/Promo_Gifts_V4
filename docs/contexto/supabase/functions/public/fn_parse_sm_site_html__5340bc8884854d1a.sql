CREATE OR REPLACE FUNCTION public.fn_parse_sm_site_html(p_html text, p_source_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ld     text;
  v_sid    text := substring(p_source_url FROM '/([0-9]+)/produto/');
  v_video  text;
  v_spec   text;
  v_fotos  jsonb;
  v_relac  jsonb;
BEGIN
  -- So o bloco de produto: a pagina tambem cita codigos e fotos de outros produtos.
  SELECT m[1] INTO v_ld
    FROM regexp_matches(p_html, '<script type="application/ld\+json">(.*?)</script>', 'g') m
   WHERE m[1] ~ '"@type"\s*:\s*"Product"'
   LIMIT 1;

  IF v_ld IS NULL THEN
    RETURN jsonb_build_object('error', 'pagina_sem_produto', 'len', length(COALESCE(p_html, '')));
  END IF;

  v_video := substring(v_ld FROM 'youtube\.com/embed/([A-Za-z0-9_-]{6,15})');
  IF v_video IS NULL THEN
    v_video := substring(p_html FROM 'youtube\.com/(?:embed/|watch\?v=)([A-Za-z0-9_-]{6,15})');
  END IF;

  -- Link do botao "Especificacoes Tecnicas": o ultimo href antes do rotulo.
  v_spec := substring(
    substring(p_html FROM '^(.*)<span>\s*Especificações Técnicas') FROM '.*href=["'']([^"'']+)["'']');
  IF v_spec !~* '^https://[^\s]+\.(png|jpe?g|webp|pdf)$' THEN v_spec := NULL; END IF;

  SELECT jsonb_agg(f.url ORDER BY f.ordem) INTO v_fotos
    FROM (SELECT m[1] AS url, min(ord) AS ordem
            FROM regexp_matches(substring(v_ld FROM '"image"\s*:\s*\[(.*?)\]'), '"(https?://[^"]+)"', 'g')
                 WITH ORDINALITY AS r(m, ord)
           GROUP BY 1) f;

  SELECT jsonb_agg(jsonb_build_object('site_id', r.site_id, 'slug', r.slug) ORDER BY r.site_id) INTO v_relac
    FROM (SELECT DISTINCT ON (m[1]) m[1]::int AS site_id, m[2] AS slug
            FROM regexp_matches(p_html, 'href=["''](?:https://www\.somarcas\.com\.br)?/([0-9]{1,9})/produto/([a-z0-9][a-z0-9-]+)', 'g') m
           WHERE m[1] IS DISTINCT FROM v_sid
           ORDER BY m[1]) r;

  RETURN jsonb_strip_nulls(jsonb_build_object(
    'codigo',           NULLIF(upper(btrim(substring(v_ld FROM '"sku"\s*:\s*"([^"]*)"'))), ''),
    'video_url',        'https://www.youtube.com/watch?v=' || v_video,
    'spec_tecnica_url', v_spec,
    'fotos_cdn',        v_fotos,
    'relacionados',     v_relac,
    'is_authenticated', false,
    'source_url',       p_source_url,
    'scraped_at',       now()
  ));
END;
$function$
