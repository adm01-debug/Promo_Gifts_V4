-- Rollback de 20261206180000_quote_approval_propaga_status
--
-- Restaura a versao de submit_quote_response vigente antes desta migration
-- (20260522113334_lote_a_05_funcoes_quote_token.sql), que apenas marcava o token
-- como respondido e NAO mexia em public.quotes.status. Os grants vigentes na
-- main (anon executa; PUBLIC e authenticated revogados, conforme
-- 20261202160200_revoke_anon_execute_submit_quote_response.sql) sao reaplicados.
-- Respostas ja gravadas em quotes por esta migration nao sao revertidas: o
-- status do orcamento e dado de negocio e volta a ser gerenciado pelo fluxo normal.

CREATE OR REPLACE FUNCTION public.submit_quote_response(_token text, _response text, _response_notes text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _response NOT IN ('approved','rejected') THEN RAISE EXCEPTION 'Invalid response value'; END IF;
  UPDATE public.quote_approval_tokens SET response=_response, response_notes=_response_notes, responded_at=now(), status='responded', updated_at=now()
  WHERE token=_token AND status='active' AND (expires_at IS NULL OR expires_at > now()) AND responded_at IS NULL;
  RETURN FOUND;
END; $$;

REVOKE EXECUTE ON FUNCTION public.submit_quote_response(text,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.submit_quote_response(text,text,text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.submit_quote_response(text,text,text) TO anon;
