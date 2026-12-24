-- Migration: 20261227130000_xbz_segunda_e_terceira_chegada
-- Rollback: supabase/rollbacks/20261227130000_rollback.sql
-- Depende de: 20261225190000 (mesma funcao fn_standardize_variant).
--
-- A XBZ informa todas as mercadorias a caminho e o fluxo diario ja grava a lista em raw_data.Containers, mas a Prata
-- le so a primeira. Medido em 21/12/2026 nas respostas guardadas da XBZ: de 399 itens com reposicao, 148 tem 2 ou mais datas.
-- As colunas next_date_2/3 e next_quantity_2/3 ja existem na Prata e no Ouro e a tela de reposicao ja as le.
--
-- fn_standardize_variant, ramo XBZ: preenche a 2a e a 3a chegada a partir de raw_data.Containers.
-- Sem lista, ou com uma chegada so, as duas ficam NULL (igual a hoje).
--
-- fn_promote_variants_of_parent, so XBZ: a lista do fornecedor vem completa a cada carga. Quando a 1a mercadoria chega,
-- a 2a vira 1a; sem este ajuste o Ouro guardaria a data antiga e mostraria a mesma mercadoria duas vezes.
--
-- Nao muda assinatura, grants, cron, coluna, preco nem estoque disponivel. Nao regrava linhas: cada item passa pela
-- funcao na proxima carga diaria do catalogo.

DO $mig$
DECLARE
  v_oid constant regprocedure := 'public.fn_standardize_variant(uuid)'::regprocedure;
  v_def text;
  v_atual constant text := $a$    v_nq1:=NULLIF(GREATEST(public.fn_safe_int(r.raw_data->>'ProximaChegadaQtd'),0),0);
$a$;
  v_novo  constant text := $b$    v_nq1:=NULLIF(GREATEST(public.fn_safe_int(r.raw_data->>'ProximaChegadaQtd'),0),0);
    -- 2a e 3a chegadas: os containers vem ordenados por data; quantidades do mesmo dia sao somadas.
    SELECT max(c.dia) FILTER (WHERE c.n=2), max(c.qtd) FILTER (WHERE c.n=2), max(c.dia) FILTER (WHERE c.n=3), max(c.qtd) FILTER (WHERE c.n=3)
      INTO v_nd2, v_nq2, v_nd3, v_nq3
      FROM (SELECT LEFT(x->>'data',10)::date AS dia, SUM(public.fn_safe_int(x->>'quantidade'))::int AS qtd,
                   row_number() OVER (ORDER BY LEFT(x->>'data',10)::date) AS n
              FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.raw_data->'Containers')='array' THEN r.raw_data->'Containers' ELSE '[]'::jsonb END) x
             WHERE x->>'data' ~ '^\d{4}-\d{2}-\d{2}' AND public.fn_safe_int(x->>'quantidade')>0
             GROUP BY 1) c;
$b$;
BEGIN
  v_def := pg_get_functiondef(v_oid);
  IF position('2a e 3a chegadas' IN v_def) > 0 THEN RETURN; END IF; -- ja aplicada
  -- o trecho precisa existir exatamente uma vez; se a funcao mudou, para aqui sem alterar nada
  IF (length(v_def) - length(replace(v_def, v_atual, ''))) <> length(v_atual) THEN
    RAISE EXCEPTION 'deriva: trecho das chegadas da XBZ nao encontrado uma unica vez em fn_standardize_variant';
  END IF;
  EXECUTE replace(v_def, v_atual, v_novo);
END
$mig$;

DO $mig2$
DECLARE
  v_oid constant regprocedure := 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure;
  v_def text;
  v_n int;
BEGIN
  v_def := pg_get_functiondef(v_oid);
  IF position('THEN v_nd[2] ELSE COALESCE' IN v_def) > 0 THEN RETURN; END IF; -- ja aplicada
  SELECT count(*) INTO v_n FROM regexp_matches(v_def, 'COALESCE\(v_nd\[([23])\], [a-z_.]+\.next_date_\1\)', 'g');
  IF v_n <> 6 THEN
    RAISE EXCEPTION 'deriva: fn_promote_variants_of_parent tem % trechos das datas 2 e 3 (esperado 6)', v_n;
  END IF;
  EXECUTE regexp_replace(v_def, 'COALESCE\(v_nd\[([23])\], ([a-z_.]+)\.next_date_\1\)',
              'CASE WHEN p_supplier_id = ''d6718a29-e954-4c1b-bd84-03ea24884900'' AND v_nd[1] IS NOT NULL THEN v_nd[\1] ELSE COALESCE(v_nd[\1], \2.next_date_\1) END', 'g');
END
$mig2$;
