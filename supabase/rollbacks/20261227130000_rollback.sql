-- Rollback de 20261227130000_xbz_segunda_e_terceira_chegada.sql
-- Volta a ler so a proxima chegada. As datas 2 e 3 ja gravadas no Ouro somem sozinhas ao vencer.

DO $rb$
DECLARE
  v_oid constant regprocedure := 'public.fn_standardize_variant(uuid)'::regprocedure;
  v_def text;
  v_atual constant text := $a$    v_nq1:=NULLIF(GREATEST(public.fn_safe_int(r.raw_data->>'ProximaChegadaQtd'),0),0);
    -- 2a e 3a chegadas: os containers vem ordenados por data; quantidades do mesmo dia sao somadas.
    SELECT max(c.dia) FILTER (WHERE c.n=2), max(c.qtd) FILTER (WHERE c.n=2), max(c.dia) FILTER (WHERE c.n=3), max(c.qtd) FILTER (WHERE c.n=3)
      INTO v_nd2, v_nq2, v_nd3, v_nq3
      FROM (SELECT LEFT(x->>'data',10)::date AS dia, SUM(public.fn_safe_int(x->>'quantidade'))::int AS qtd,
                   row_number() OVER (ORDER BY LEFT(x->>'data',10)::date) AS n
              FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.raw_data->'Containers')='array' THEN r.raw_data->'Containers' ELSE '[]'::jsonb END) x
             WHERE x->>'data' ~ '^\d{4}-\d{2}-\d{2}' AND public.fn_safe_int(x->>'quantidade')>0
             GROUP BY 1) c;
$a$;
  v_novo  constant text := $b$    v_nq1:=NULLIF(GREATEST(public.fn_safe_int(r.raw_data->>'ProximaChegadaQtd'),0),0);
$b$;
BEGIN
  v_def := pg_get_functiondef(v_oid);
  -- o trecho precisa existir exatamente uma vez; se a funcao mudou, para aqui sem alterar nada
  IF (length(v_def) - length(replace(v_def, v_atual, ''))) <> length(v_atual) THEN
    RAISE EXCEPTION 'deriva: trecho das chegadas da XBZ nao encontrado uma unica vez em fn_standardize_variant';
  END IF;
  EXECUTE replace(v_def, v_atual, v_novo);
END
$rb$;

DO $rb2$
DECLARE
  v_oid constant regprocedure := 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure;
BEGIN
  EXECUTE regexp_replace(pg_get_functiondef(v_oid),
    'CASE WHEN p_supplier_id = ''[0-9a-f-]+'' AND v_nd\[1\] IS NOT NULL THEN v_nd\[[23]\] ELSE (COALESCE\(v_nd\[[23]\], [a-z_.0-9]+\)) END', '\1', 'g');
END
$rb2$;
