-- Rollback de 20261220195500 (Medallion 4.3 item 2: has_video em v_products_public)
--
-- Remover uma coluna de view exige DROP VIEW, e v_products_public tem 39
-- objetos dependentes (DROP ... CASCADE os apagaria). A coluna é aditiva,
-- derivada (products.videos), sem grant para anon e sem dado próprio: deixá-la
-- não muda nenhum outro comportamento. Por isso este rollback é DOCUMENTAL:
-- só confirma o estado e não altera nada. Para desligar o selo, reverta a PR do
-- frontend que lê has_video. Nunca re-concede grant a anon.

DO $rb$
DECLARE v_md5 text;
BEGIN
  SET LOCAL search_path = '';
  v_md5 := md5(pg_get_viewdef('public.v_products_public'::regclass));
  IF v_md5 NOT IN ('ea86b30ae659185ff0b5bb88fdd8e55b', '728ed38dbb46948ed02c99feaaf89d4e') THEN
    RAISE EXCEPTION 'ROLLBACK 4.3: v_products_public em corpo inesperado (md5 %) — revisar à mão', v_md5;
  END IF;
  RAISE NOTICE 'ROLLBACK 4.3: nada a desfazer no banco (md5 %); desligar o selo revertendo o frontend', v_md5;
END
$rb$;
