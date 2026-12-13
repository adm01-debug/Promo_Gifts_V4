\set ON_ERROR_STOP on

DO $$
DECLARE r record;
BEGIN
  -- 1) capacidade útil = 8 L * 0.75 = 6 L; item de 1 L cabe
  SELECT * INTO r FROM public.fn_check_item_fits('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1',0);
  IF r.packaging_volume <> 6.00 THEN RAISE EXCEPTION 'capacidade util esperada 6.00, veio %', r.packaging_volume; END IF;
  IF r.fits IS NOT TRUE THEN RAISE EXCEPTION 'item de 1L deveria caber (fits=%)', r.fits; END IF;

  -- 2) volume cabe mas orientação não: 30 cm não entra em caixa de 20 cm
  SELECT * INTO r FROM public.fn_check_item_fits('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2',0);
  IF r.product_volume > r.packaging_volume THEN RAISE EXCEPTION 'caso 2 nao testa orientacao: volume % > capacidade %', r.product_volume, r.packaging_volume; END IF;
  IF r.fits IS NOT FALSE THEN RAISE EXCEPTION 'item 30x2x2 deveria ser recusado por orientacao (fits=%)', r.fits; END IF;

  -- 3) 18x18x18 = 5.832 L: cabe em volume e em dimensão
  SELECT * INTO r FROM public.fn_check_item_fits('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a3',0);
  IF r.fits IS NOT TRUE THEN RAISE EXCEPTION 'item 18x18x18 deveria caber (fits=%)', r.fits; END IF;

  -- 4) 20x20x20 = 8 L: orientação ok, mas passa da capacidade útil (prova o fator 0.75)
  SELECT * INTO r FROM public.fn_check_item_fits('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a4',0);
  IF r.fits IS NOT FALSE THEN RAISE EXCEPTION 'item 20x20x20 deveria ser recusado por volume util (fits=%)', r.fits; END IF;

  -- 5) acúmulo: 5.5 L já usados + 1 L não cabem em 6 L
  SELECT * INTO r FROM public.fn_check_item_fits('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1',5.5);
  IF r.fits IS NOT FALSE THEN RAISE EXCEPTION 'acumulo 5.5L+1L deveria estourar (fits=%)', r.fits; END IF;
  IF r.available_volume <> 0.50 THEN RAISE EXCEPTION 'disponivel esperado 0.50, veio %', r.available_volume; END IF;

  -- 6) produto sem dimensões -> sem dados, não bloqueia
  INSERT INTO public.products (id, product_type, is_kit) VALUES ('00000000-0000-0000-0000-0000000000a9','product',false);
  SELECT * INTO r FROM public.fn_check_item_fits('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a9',0);
  IF r.fits IS NOT NULL THEN RAISE EXCEPTION 'produto sem dims deveria devolver NULL (fits=%)', r.fits; END IF;

  -- 7) caixa sem dimensões internas -> sem dados, não bloqueia
  SELECT * INTO r FROM public.fn_check_item_fits('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1',0);
  IF r.fits IS NOT NULL THEN RAISE EXCEPTION 'caixa sem dims deveria devolver NULL (fits=%)', r.fits; END IF;

  RAISE NOTICE 'kit-fit-parity: 7 assercoes OK';
END $$;

SELECT 'kit-fit-parity OK' AS resultado;
