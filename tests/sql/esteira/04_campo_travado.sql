-- Cenário 4: campo travado por uma pessoa não é sobrescrito pela esteira.
-- Uma pessoa edita nome, descrição e custo do produto (a trava nasce do gatilho de edição manual);
-- depois o fornecedor manda outro nome, outra descrição e outro preço. A Prata recebe a mudança
-- (prova de que a esteira rodou) e o Ouro mantém o que a pessoa escreveu.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  c text; v_forn text; v_pai text; v_pid uuid; v_r jsonb; v_sid uuid; v_trava text[];
  p record; v_pad record; v_ajuste jsonb; v_desc_novo text; v_preco_novo numeric; v_raw jsonb; r record;
  v_ruim text;
BEGIN
  FOREACH c IN ARRAY pg_temp.fornecedores() LOOP
    v_forn := pg_temp.nome_forn(c);
    BEGIN
      v_sid := pg_temp.sup(c);
      v_pai := pg_temp.clonar(c, 'd');
      v_r := pg_temp.esteira(c);
      v_pid := pg_temp.prod(c, v_pai);
      IF v_pid IS NULL THEN
        PERFORM pg_temp.rpt(v_forn, '4 campo travado', false, 'preparo falhou: produto não nasceu; ' || pg_temp.erros_esteira(v_r));
        CONTINUE;
      END IF;

      -- 4.a uma pessoa edita (a esteira está fora: transação "da tela")
      PERFORM pg_temp.nova_transacao();
      PERFORM pg_temp.como_usuario((SELECT user_id FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1));   -- trava só nasce com pessoa logada (F3.2)
      UPDATE public.products SET name = 'Nome escrito por pessoa', description = 'DESCRIÇÃO ESCRITA POR PESSOA', cost_price = 999.99
       WHERE id = v_pid;
      PERFORM pg_temp.nova_transacao();   -- a pessoa saiu: o que vem depois é a esteira
      SELECT locked_fields INTO v_trava FROM public.products WHERE id = v_pid;
      IF NOT (v_trava @> ARRAY['name','description','cost_price']) THEN
        PERFORM pg_temp.rpt(v_forn, '4.1 trava nasce da edição de uma pessoa', false,
          'esperava name, description, cost_price travados; veio ' || COALESCE(array_to_string(v_trava, ','), 'nada'));
        CONTINUE;
      END IF;
      PERFORM pg_temp.rpt(v_forn, '4.1 trava nasce da edição de uma pessoa', true, array_to_string(v_trava, ','));

      -- 4.b o fornecedor manda nome, descrição e preço novos (a Prata tem de refletir)
      v_desc_novo := 'Descrição nova do fornecedor ' || c;
      v_preco_novo := 7.77;
      FOR r IN SELECT * FROM _fam WHERE code = c AND tag = 'd' ORDER BY ref LOOP
        v_raw := r.raw || jsonb_build_object(pg_temp.k_nome(c), 'NOME NOVO DO FORNECEDOR ' || c,
                                             pg_temp.k_desc(c), v_desc_novo);
        IF c = 'ASIA' THEN
          v_raw := v_raw || jsonb_build_object('preco', v_preco_novo::text);
          -- a API da Asia carrega o preço no pai e em cada variação; o custo da variante vem da variação
          IF jsonb_typeof(v_raw -> 'variacoes') = 'array' THEN
            v_raw := jsonb_set(v_raw, '{variacoes}',
                       (SELECT COALESCE(jsonb_agg(e || jsonb_build_object('preco', v_preco_novo::text)), '[]'::jsonb)
                          FROM jsonb_array_elements(v_raw -> 'variacoes') AS t(e)));
          END IF;
        ELSE
          v_raw := v_raw || jsonb_build_object(pg_temp.k_preco(c), v_preco_novo);
        END IF;
        PERFORM pg_temp.enviar(c, r.ref, v_raw, NULL, pg_temp.lote(c, 'mudança'));   -- só o cadastro: o estoque não vai junto
        UPDATE _fam SET raw = v_raw WHERE code = c AND tag = 'd' AND ref = r.ref;
      END LOOP;
      v_r := pg_temp.esteira(c);

      -- 4.2 a Prata recebeu a mudança (senão o teste seria vazio)
      SELECT pp.name, pp.description, pp.cost_price INTO v_pad
        FROM public.produtos_padronizacao pp WHERE pp.supplier_id = v_sid AND pp.supplier_reference = v_pai;
      PERFORM pg_temp.rpt(v_forn, '4.2 Prata recebe a mudança do fornecedor',
        v_pad.description = v_desc_novo,
        format('descrição da Prata: %s', left(COALESCE(v_pad.description, 'vazia'), 60)));

      -- 4.3 o Ouro manteve o que a pessoa escreveu
      SELECT pr.name, pr.description, pr.cost_price, pr.locked_fields INTO p FROM public.products pr WHERE pr.id = v_pid;
      v_ruim := concat_ws('; ',
        CASE WHEN lower(p.name) IS DISTINCT FROM 'nome escrito por pessoa' THEN 'nome sobrescrito: ' || left(p.name, 40) END,
        CASE WHEN p.description IS DISTINCT FROM 'DESCRIÇÃO ESCRITA POR PESSOA' THEN 'descrição sobrescrita' END,
        CASE WHEN p.cost_price IS DISTINCT FROM 999.99 THEN 'custo sobrescrito: ' || p.cost_price END);
      PERFORM pg_temp.rpt(v_forn, '4.3 Ouro mantém o campo travado', v_ruim = '', COALESCE(NULLIF(v_ruim, ''), 'nome, descrição e custo preservados'));

      -- 4.4 o que NÃO está travado continua fluindo (controle: sem isso o teste podia passar com a promoção parada)
      PERFORM pg_temp.rpt(v_forn, '4.4 campo livre continua atualizando (custo da fonte)',
        EXISTS (SELECT 1 FROM public.variant_supplier_sources s JOIN public.product_variants pv ON pv.id = s.variant_id
                 WHERE pv.product_id = v_pid) AND
        NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources s JOIN public.product_variants pv ON pv.id = s.variant_id
                     WHERE pv.product_id = v_pid AND s.cost_price IS DISTINCT FROM v_preco_novo),
        (SELECT 'custos das fontes: ' || string_agg(DISTINCT s.cost_price::text, ',') FROM public.variant_supplier_sources s
           JOIN public.product_variants pv ON pv.id = s.variant_id WHERE pv.product_id = v_pid));
    EXCEPTION WHEN OTHERS THEN
      PERFORM pg_temp.erro(v_forn, '4 campo travado', SQLERRM);
    END;
  END LOOP;
END
$teste$;
\ir _fim.sql
ROLLBACK;
