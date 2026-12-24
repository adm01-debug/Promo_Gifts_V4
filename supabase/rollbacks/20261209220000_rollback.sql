-- Rollback: 20261209220000_comentarios_catalogo_orfaos
-- Remove o prefixo adicionado pela migration, restaurando o comentario anterior (ou NULL).
DO $rb$
DECLARE o record; c text; pos int;
BEGIN
  FOR o IN SELECT p.oid, p.oid::regprocedure AS sig, obj_description(p.oid,'pg_proc') AS cm
           FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
           WHERE n.nspname='public' AND obj_description(p.oid,'pg_proc') LIKE '%(catalogado 2026-12-09%' LOOP
    pos := position(' || Anterior: ' IN o.cm);
    c := CASE WHEN pos>0 THEN substr(o.cm, pos+14) ELSE NULL END;
    EXECUTE format('COMMENT ON FUNCTION %s IS %L', o.sig, c);
  END LOOP;
  FOR o IN SELECT c2.oid, c2.relname, obj_description(c2.oid,'pg_class') AS cm
           FROM pg_class c2 JOIN pg_namespace n ON n.oid=c2.relnamespace
           WHERE n.nspname='public' AND c2.relkind IN ('r','p') AND obj_description(c2.oid,'pg_class') LIKE '%(catalogado 2026-12-09%' LOOP
    pos := position(' || Anterior: ' IN o.cm);
    c := CASE WHEN pos>0 THEN substr(o.cm, pos+14) ELSE NULL END;
    EXECUTE format('COMMENT ON TABLE public.%I IS %L', o.relname, c);
  END LOOP;
END
$rb$;
