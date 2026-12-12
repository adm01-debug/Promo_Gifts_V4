-- Migration: 20261218120000_custom_kits_price_integrity
-- Rollback: supabase/rollbacks/20261218120000_rollback.sql
--
-- Faz o banco cobrar a soma que o Kit Maker ja usa.
--
-- Causa (auditoria 2026-11-28, anexo A linha 60): duplicar um kit em
-- src/pages/kit-builder/KitLibraryPage.tsx:224 faz INSERT direto em
-- public.custom_kits com o payload inteiro vindo do navegador —
-- buildCustomKitInsert copia total_price, items_price, box_price e
-- personalization_price da linha de origem sem recalcular nada. A RPC
-- save_custom_kit_atomic também só exige que os valores existam e sejam
-- não-negativos. Nenhum caminho no servidor confere se
-- total_price = box_price + items_price + personalization_price.
--
-- A invariante é real e vale hoje: em produção, 32 de 32 custom_kits
-- satisfazem a igualdade exatamente (0 divergências acima de 1 centavo).
-- O front a calcula em src/lib/kit-builder/price-calculator.ts:158
-- (total = subtotal = produtos + personalização, em centavos).
--
-- Escopo do trigger: só linhas com total_price preenchido. Kit rascunho sem
-- preço (total_price IS NULL) continua aceito — é o estado inicial do builder.
-- Se qualquer parcela vier NULL, é tratada como 0.

CREATE OR REPLACE FUNCTION public.fn_custom_kits_assert_price_sum()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  _expected numeric(14,2);
  _total    numeric(14,2);
BEGIN
  IF NEW.total_price IS NULL THEN
    RETURN NEW;
  END IF;

  _total := round(NEW.total_price, 2);
  _expected := round(
    COALESCE(NEW.box_price, 0)
    + COALESCE(NEW.items_price, 0)
    + COALESCE(NEW.personalization_price, 0),
    2
  );

  IF _expected <> _total THEN
    RAISE EXCEPTION
      'custom_kits: total_price (%) nao corresponde a soma box_price + items_price + personalization_price (%)',
      _total, _expected
      USING ERRCODE = '22023',
            HINT = 'Recalcule o total no servidor ou envie as parcelas coerentes.';
  END IF;

  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.fn_custom_kits_assert_price_sum() IS
  'Guarda de integridade do Kit Maker: total_price deve ser a soma das parcelas (anexo A linha 60).';

DROP TRIGGER IF EXISTS trg_custom_kits_price_sum ON public.custom_kits;
CREATE TRIGGER trg_custom_kits_price_sum
  BEFORE INSERT OR UPDATE OF total_price, box_price, items_price, personalization_price
  ON public.custom_kits
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_custom_kits_assert_price_sum();

-- Validação: nenhuma linha existente pode violar a regra nova.
DO $$
DECLARE
  _bad integer;
BEGIN
  SELECT count(*) INTO _bad
  FROM public.custom_kits
  WHERE total_price IS NOT NULL
    AND round(total_price, 2) <> round(
      COALESCE(box_price, 0) + COALESCE(items_price, 0) + COALESCE(personalization_price, 0), 2
    );

  IF _bad > 0 THEN
    RAISE EXCEPTION '[P0 #4] % custom_kits ja violam a soma de precos', _bad;
  END IF;

  RAISE NOTICE 'OK: 0 custom_kits violam a soma de precos';
END;
$$;
