-- =============================================================================
-- Devolve o EXECUTE de `anon` nas 6 RPCs de leitura/telemetria/assinatura que o
-- site chama SEM login.
--
-- NAO entram aqui, e isto e deliberado: `submit_quote_response` e
-- `sign_quote_response`. A migration 20261224190000_trava_status_champions_em_quotes.sql
-- REVOGOU as duas de PUBLIC/anon/authenticated por REGRA DE NEGOCIO do dono
-- (13/12/2026, RN-24): aprovacao, recusa e pedido do orcamento acontecem SO no
-- Promo Champions V2.1, e voltam ao Gifts pela edge receive-crm-callback ->
-- fn_apply_crm_callback (service_role). A tela ja respeita isso: a #5321 tirou os
-- botoes e src/hooks/quotes/usePublicQuoteApproval.ts:149-150 chama
-- assertQuoteStatusWritableInGifts ANTES da RPC, que portanto nunca e alcancada.
-- Conceder `anon` nelas reabriria um caminho que o dono fechou. `sign_quote_public`
-- (assinatura eletronica, nao grava status) ficou de fora daquele REVOKE e nao tem
-- guarda na tela: segue sendo funcionalidade viva do Gifts.
-- Rollback: supabase/rollbacks/20261227150000_rollback.sql
--
-- EFEITO VISIVEL HOJE (medido em producao, nao suposicao):
--   * /aprovacao/:token  — link que o cliente recebe por e-mail para aprovar o
--     orcamento (montado em src/components/quotes/QuoteApprovalLinkDialog.tsx:115
--     e asserido em supabase/functions/send-transactional-email/index_test.ts:13).
--     A primeira chamada do hook `usePublicQuoteApproval` ja falha:
--       get_quote_public_by_token  como anon -> 42501 permission denied
--     Ou seja: nenhum cliente consegue abrir, visualizar ou assinar orcamento.
--   * /aprovar/:token    — segunda implementacao do mesmo portal
--     (src/hooks/quotes/useQuotePublicPortal.ts), igualmente quebrada:
--       get_quote_public_portal    como anon -> 42501 permission denied
--   * /sitemap.xml       — api/sitemap.ts:121 usa VITE_SUPABASE_PUBLISHABLE_KEY,
--     isto e, chama como `anon`:
--       get_sitemap_public(1,0)    como anon -> 42501 permission denied
--     O handler converte isso em SitemapUpstreamError: o sitemap de SEO esta no ar
--     devolvendo erro.
--
-- CAUSA RAIZ: o par de migrations de maio/2026
--   20260512000009_t33_revoke_anon_execute_public_functions.sql
--     -> REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon;
--   20260512000010_t33b_revoke_public_grant_authenticated.sql
--     -> REVOKE ... FROM PUBLIC; GRANT ... TO authenticated, service_role;
-- ficou meses fora do banco e foi aplicado em producao no mutirao de 2026-12-12
-- que zerou o gap repo x ledger (o mesmo mutirao descrito em
-- 20261223130000_restaura_search_path_achatado_12_12.sql). Como sao comandos em
-- ALL FUNCTIONS, eles passaram por cima de grants pontuais que migrations
-- POSTERIORES ja tinham concedido. A assinatura do estrago esta na ACL atual
-- das funcoes afetadas: {postgres=X,authenticated=X,service_role=X} — sem PUBLIC e sem
-- anon, exatamente o que o par t33/t33b produz.
--
-- Prova de que o repo declara `anon` para cada uma delas:
--   20261222140000_public_quote_portal.sql:
--     GRANT EXECUTE ON FUNCTION public.get_quote_public_by_token(text) TO anon, service_role;
--     GRANT EXECUTE ON FUNCTION public.sign_quote_public(...)          TO anon, service_role;
--     GRANT EXECUTE ON FUNCTION public.mark_quote_viewed(text)         TO anon, service_role;
--     — e o proprio bloco de validacao dela exige
--       has_function_privilege('anon', ..., 'EXECUTE'), hoje falso em producao.
--   20261222130000_quote_public_approval_portal.sql:224-226:
--     GRANT EXECUTE ON FUNCTION public.get_quote_public_portal(text)   TO anon, authenticated, service_role;
--     GRANT EXECUTE ON FUNCTION public.mark_quote_token_viewed(text)   TO anon, authenticated, service_role;
--     (sign_quote_response constava da mesma linha, mas saiu pelo REVOKE de RN-24.)
--   get_sitemap_public:    20261127170000_security_definer_remove_pg_temp.sql.
--
-- POR QUE E SEGURO (corpo de cada funcao conferido em producao):
--   * As 5 funcoes de orcamento so respondem ao token exato de
--     public.quote_approval_tokens e todas filtram
--     (expires_at IS NULL OR expires_at > now()). Token invalido/expirado
--     devolve NULL ou false, sem distinguir "nao existe" de "expirou".
--   * O recorte devolvido ao cliente nao tem preco de custo, fornecedor,
--     credencial nem PII de vendedor (`internal_notes` e omitido de proposito).
--     Nada aqui toca stock_daily_summary, stock_snapshots ou suppliers, entao a
--     decisao do dono de 16/12/2026 (custo e credencial fechados) segue valendo.
--   * As assinaturas sao imutaveis: sign_quote_public tem `AND signed_at IS NULL`
--     no WHERE, entao reenviar o formulario nao sobrescreve a prova registrada.
--   * get_sitemap_public devolve o que o sitemap publico ja publica por definicao.
--   * Todas sao SECURITY DEFINER com search_path fixo; o corpo de cada uma foi
--     executado com token-sonda em producao e nenhuma falhou (so nao achou linha).
--
-- ESCOPO DELIBERADAMENTE MINIMO — nao entram aqui:
--   * get_quote_token_public, get_quote_approval_summary e mark_quote_approval_viewed:
--     o repo tambem declara `anon`, mas nenhuma delas tem consumidor vivo
--     (so aparecem em src/integrations/supabase/types.ts). Sem caminho real,
--     sem grant. Aposentar ou ligar essas 3 fica para PR propria.
--   * fn_check_login_allowed: so e chamada pelas edge functions `check-login` e
--     `log-login-attempt`, que usam service_role. `anon` nao precisa.
--   * O `authenticated` existente NAO e revogado. A 20261222140000 chegou a
--     exigir que `authenticated` nao executasse sign_quote_public, mas tirar isso
--     agora quebraria o cliente que abre o link ja logado, e nao e escalonamento:
--     a funcao continua exigindo token valido e nao devolve dado restrito.
--   * O search_path dessas funcoes esta achatado desde 12/12 (`public` em 6 delas,
--     `public, pg_catalog` em get_sitemap_public).
--     Nenhuma quebra por isso — os corpos qualificam o que usam e todos foram
--     executados em producao nesta investigacao. Realinhar repo x banco e um
--     diff de outra natureza; fica para PR propria.
--
-- Idempotente: GRANT repetido nao tem efeito colateral.
-- =============================================================================

-- ── /aprovacao/:token — o portal que o e-mail realmente linka ───────────────
GRANT EXECUTE ON FUNCTION public.get_quote_public_by_token(text) TO anon;
GRANT EXECUTE ON FUNCTION public.mark_quote_viewed(text) TO anon;
GRANT EXECUTE ON FUNCTION public.sign_quote_public(text, text, text, text, text) TO anon;

-- ── /aprovar/:token — segunda implementacao do mesmo portal ─────────────────
GRANT EXECUTE ON FUNCTION public.get_quote_public_portal(text) TO anon;
GRANT EXECUTE ON FUNCTION public.mark_quote_token_viewed(text) TO anon;

-- ── /sitemap.xml ───────────────────────────────────────────────────────────
GRANT EXECUTE ON FUNCTION public.get_sitemap_public(integer, integer) TO anon;

-- PostgREST guarda o cache de privilegios; sem o reload o 42501 persiste ate o
-- proximo restart do schema cache (mesmo motivo registrado em
-- 20260623183418_fix_anon_grants_rls_functions_pgrst_reload.sql).
NOTIFY pgrst, 'reload schema';

-- ── Validacao: falha a migration se algum grant nao pegou ──────────────────
DO $validate$
DECLARE
  _faltando text;
BEGIN
  SELECT string_agg(sig, ', ')
    INTO _faltando
    FROM (
      VALUES
        ('public.get_quote_public_by_token(text)'),
        ('public.mark_quote_viewed(text)'),
        ('public.sign_quote_public(text,text,text,text,text)'),
        ('public.get_quote_public_portal(text)'),
        ('public.mark_quote_token_viewed(text)'),
        ('public.get_sitemap_public(integer,integer)')
    ) AS t(sig)
   WHERE NOT has_function_privilege('anon', sig, 'EXECUTE');

  IF _faltando IS NOT NULL THEN
    RAISE EXCEPTION 'anon continua sem EXECUTE em: %', _faltando;
  END IF;

  RAISE NOTICE '✓ as 6 RPCs publicas voltaram a responder para anon.';
END;
$validate$;
