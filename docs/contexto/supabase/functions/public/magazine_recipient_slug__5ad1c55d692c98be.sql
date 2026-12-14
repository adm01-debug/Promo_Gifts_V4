CREATE OR REPLACE FUNCTION public.magazine_recipient_slug(p_name text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v text;
BEGIN
  v := pg_catalog.lower(coalesce(p_name, ''));
  v := pg_catalog.translate(v, 'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ', 'aaaaaaeeeeiiiiooooouuuucnyy');
  v := pg_catalog.regexp_replace(v, '[^a-z0-9]+', '-', 'g');
  v := pg_catalog.btrim(v, '-');
  v := pg_catalog.left(v, 40);
  v := pg_catalog.btrim(v, '-');
  IF v = '' THEN
    v := 'cliente';
  END IF;
  -- Subdomínios técnicos que nunca podem ser de cliente.
  IF v IN ('www','api','app','admin','mail','email','smtp','imap','pop','ftp','webmail','cpanel',
           'ns','ns1','ns2','dns','mx','autodiscover','autoconfig','vercel','supabase','r') THEN
    v := v || '-cliente';
  END IF;
  RETURN v;
END;
$function$
