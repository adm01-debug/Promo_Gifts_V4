-- Rollback: 20261211030000_f23_prata_valida_e_reabre
-- Tira o gatilho de validação/reabertura e as 4 funções F2.3. Nenhuma função da esteira foi alterada pela migration,
-- então não há nada a restaurar nelas.
-- Dado: o que a migration gravou em validation_errors (entradas com a chave "nivel", só da F2.3) volta a NULL, que era
-- o estado de todas as Pratas antes; entradas do padronizador (sem "nivel") ficam. updated_at não anda.
-- Pratas que o gatilho já tinha reaberto (status 'standardized') ficam assim: a promoção normal as leva ao Ouro e
-- devolve 'promoted'. Nenhuma linha é apagada.

SELECT set_config('app.f23_validando', 'on', true);  -- o gatilho ainda existe neste ponto e preserva updated_at

UPDATE public.produtos_padronizacao pp
   SET validation_errors = NULL
 WHERE pp.validation_errors IS NOT NULL
   AND jsonb_typeof(pp.validation_errors) = 'array'
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(pp.validation_errors) e WHERE NOT (e ? 'nivel'));

SELECT set_config('app.f23_validando', '', true);

DROP TRIGGER IF EXISTS trg_zz_pad_f23_valida_e_reabre ON public.produtos_padronizacao;
DROP FUNCTION IF EXISTS public.fn_f23_prata_valida_e_reabre();
DROP FUNCTION IF EXISTS public.fn_f23_validar_prata_lote(integer);
DROP FUNCTION IF EXISTS public.fn_f23_validar_prata(uuid);
DROP FUNCTION IF EXISTS public.fn_f23_prata_faltas(public.produtos_padronizacao);
