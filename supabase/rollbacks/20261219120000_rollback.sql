-- Rollback de 20261219120000_r1_emissao_ensaio
-- A migration so cria 4 visoes e 6 funcoes novas (fn_r1_* / v_r1_*), sem gravar nada: nao ha dado a perder.
-- Unica excecao possivel: contador reservado por fn_r1_proximo_numero(.., false); isso exige sigla aprovada, entao
-- o bloco abaixo recusa se alguma sigla ja foi aprovada ou algum numero ja foi reservado (numero queimado nao volta).
SET LOCAL lock_timeout = '10s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.product_code_registry)
     OR EXISTS (SELECT 1 FROM public.product_code_counters WHERE last_seq > 0)
     OR EXISTS (SELECT 1 FROM public.product_families WHERE status = 'aprovada') THEN
    RAISE EXCEPTION 'rollback recusado: ha sigla aprovada ou numero ja reservado/emitido. Reveja antes de remover as funcoes de emissao.';
  END IF;
END $$;

DROP VIEW IF EXISTS public.v_r1_variantes_sem_codigo;
DROP VIEW IF EXISTS public.v_r1_produtos_sem_codigo;
DROP FUNCTION IF EXISTS public.fn_r1_relatorio_ensaio(integer);
DROP FUNCTION IF EXISTS public.fn_r1_proximo_numero(text, boolean);
DROP FUNCTION IF EXISTS public.fn_r1_resolve_family_motivo(uuid);
DROP FUNCTION IF EXISTS public.fn_r1_resolve_family(uuid);
DROP VIEW IF EXISTS public.v_r1_variante_sufixo;
DROP VIEW IF EXISTS public.v_r1_produto_familia;
DROP FUNCTION IF EXISTS public.fn_r1_formata_codigo(text, integer);
DROP FUNCTION IF EXISTS public.fn_r1_exige_acesso(boolean);
