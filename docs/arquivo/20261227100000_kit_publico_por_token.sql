-- ============================================================
-- ARQUIVADO — NÃO APLICAR (retirado de supabase/migrations em 2026-12-30)
-- ============================================================
-- Motivo: as duas funções desta migration concedem EXECUTE a `anon`
-- (linhas 172-173 originais):
--   GRANT EXECUTE ON FUNCTION public.get_kit_public_by_token(text) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.mark_kit_viewed(text)       TO anon, authenticated;
-- O dono PROIBIU link público anônimo no Gifts (decisão de 16/12/2026
-- registrada no próprio corpo abaixo, e reforçada na #6131). Enquanto o
-- arquivo morasse em supabase/migrations, a integração aplicaria essas
-- concessões no dia em que o registro de migration fosse sincronizado.
--
-- O desenho continua válido: SECURITY DEFINER, payload montado chave a chave,
-- nenhum GRANT de tabela. Para voltar, primeiro decidir se o consumidor
-- (/kit/:token) exige login — nesse caso troque `TO anon, authenticated`
-- por `TO authenticated` e remova o caminho sem sessão.
--
-- Restante do arquivo: texto original, sem alteração.
-- ============================================================

-- ============================================================
-- Kit público por token — fecha o ciclo de `public.kit_share_tokens`
-- ============================================================
-- Diagnóstico (2026-12-18):
--   * `public.kit_share_tokens` existe em produção com schema completo
--     (token, kit_id, seller_id, client_name, client_email, status,
--     expires_at, viewed_at), UNIQUE em token, FK para custom_kits
--     ON DELETE CASCADE, índice idx_kit_share_tokens_kit_id e três gatilhos
--     vivos (trg_owner__kit_share_tokens__seller_id,
--     trg_validate_kit_share_token_status, trg_dispatch_webhook_kit_share).
--   * A policy "Sellers can manage own kit share tokens" já deixa o vendedor
--     gerar o próprio token.
--   * Mas a tabela tem 0 linhas e, fora de `src/integrations/supabase/types.ts`,
--     NENHUM arquivo do app a cita — nem hook, nem página, nem edge. O próprio
--     COMMENT da tabela registra isso ("LEGADO (catalogado 2026-12-09...):
--     Nenhum no app (0 ocorrências em src/ e edges)").
--   * Resultado: metade de uma funcionalidade. O backend foi construído e o
--     consumidor nunca. Esta migration entrega o lado que faltava no banco.
--
-- O que esta migration cria (nada de DDL destrutivo, nada de GRANT de tabela):
--   1. `get_kit_public_by_token(text)` — leitura anônima por token, SECURITY
--      DEFINER e STABLE, devolve jsonb com uma lista de colunas escolhida a dedo.
--   2. `mark_kit_viewed(text)`        — grava a primeira abertura do link.
--
-- Por que RPC e não policy de SELECT anônimo (decisão do dono, 16/12/2026):
--   `custom_kits.items_data` carrega `stock` por item, e estoque não é liberado
--   a usuário anônimo. Uma policy de SELECT devolveria a linha inteira. A RPC
--   monta o payload chave a chave, então o que não está escrito aqui não sai do
--   banco. Nenhum `GRANT SELECT` em `custom_kits` ou `kit_share_tokens` para
--   `anon` — e esta migration não concede nenhum.
--
-- Campos deliberadamente FORA do payload público (não são do cliente):
--   custom_kits : user_id, organization_id, revision, is_favorite, is_pinned,
--                 last_used_at, personalization_data (contém rascunho interno),
--                 volume_usage_percent, tag, status, created_at, updated_at.
--   items_data  : stock, compatibility, lineId, hasVariantOptions,
--                 isReplaceable, volume, dimensionsKnown.
--   token       : seller_id, client_email, id (identificadores internos).
--
-- Em produção é aditiva: só cria duas funções novas.
-- Rollback em supabase/rollbacks/20261227100000_rollback.sql.

CREATE OR REPLACE FUNCTION public.get_kit_public_by_token(_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _t public.kit_share_tokens;
  _k public.custom_kits;
BEGIN
  -- Token curto nunca é válido: corta sondagem antes de tocar a tabela.
  IF _token IS NULL OR pg_catalog.length(_token) < 8 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO _t
  FROM public.kit_share_tokens kst
  WHERE kst.token = _token
    AND kst.status = 'active'
    AND (kst.expires_at IS NULL OR kst.expires_at > pg_catalog.now())
  LIMIT 1;

  -- Token inexistente, revogado ou expirado devolve NULL (o front trata como
  -- link inválido). Mesma resposta para os três casos, de propósito: não
  -- distinguir "não existe" de "expirou" para quem sonda tokens.
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO _k FROM public.custom_kits ck WHERE ck.id = _t.kit_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'token', jsonb_build_object(
      'status',      _t.status,
      'expires_at',  _t.expires_at,
      'client_name', _t.client_name,
      'viewed_at',   _t.viewed_at
    ),
    'kit', jsonb_build_object(
      'id',                    _k.id,
      'name',                  _k.name,
      'description',           _k.description,
      'kit_type',              _k.kit_type,
      'kit_quantity',          _k.kit_quantity,
      'total_price',           _k.total_price,
      'items_price',           _k.items_price,
      'box_price',             _k.box_price,
      'personalization_price', _k.personalization_price,
      'color',                 _k.color,
      'icon',                  _k.icon,
      'box',
        CASE
          WHEN pg_catalog.jsonb_typeof(_k.box_data) = 'object' THEN jsonb_build_object(
            'id',            _k.box_data ->> 'id',
            'name',          _k.box_data ->> 'name',
            'sku',           _k.box_data ->> 'sku',
            'imageUrl',      _k.box_data ->> 'imageUrl',
            'boxType',       _k.box_data ->> 'boxType',
            'material',      _k.box_data ->> 'material',
            'price',         _k.box_data -> 'price',
            'internalWidth',  _k.box_data -> 'internalWidth',
            'internalHeight', _k.box_data -> 'internalHeight',
            'internalDepth',  _k.box_data -> 'internalDepth'
          )
          ELSE NULL
        END,
      'items',
        CASE
          WHEN pg_catalog.jsonb_typeof(_k.items_data) = 'array' THEN COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id',                    it ->> 'id',
              'name',                  it ->> 'name',
              'sku',                   it ->> 'sku',
              'imageUrl',              it ->> 'imageUrl',
              'category',              it ->> 'category',
              'material',              it ->> 'material',
              'quantity',              it -> 'quantity',
              'price',                 it -> 'price',
              'width',                 it -> 'width',
              'height',                it -> 'height',
              'depth',                 it -> 'depth',
              'weight',                it -> 'weight',
              'allowsPersonalization', it -> 'allowsPersonalization',
              'isOptional',            it -> 'isOptional'
            ))
            FROM pg_catalog.jsonb_array_elements(_k.items_data) AS it
          ), '[]'::jsonb)
          ELSE '[]'::jsonb
        END
    )
  );
END;
$function$;

COMMENT ON FUNCTION public.get_kit_public_by_token(text) IS
  'Leitura anônima de um kit por token de compartilhamento (/kit/:token). SECURITY DEFINER porque kit_share_tokens e custom_kits não têm — e não devem ter — GRANT para anon. Devolve apenas as colunas escritas no jsonb: estoque, dados do vendedor e rascunho de personalização ficam de fora (decisão do dono, 16/12/2026).';

CREATE OR REPLACE FUNCTION public.mark_kit_viewed(_token text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _token IS NULL OR pg_catalog.length(_token) < 8 THEN
    RETURN false;
  END IF;

  UPDATE public.kit_share_tokens
     SET viewed_at  = pg_catalog.now(),
         updated_at = pg_catalog.now()
   WHERE token = _token
     AND viewed_at IS NULL
     AND status = 'active'
     AND (expires_at IS NULL OR expires_at > pg_catalog.now());

  RETURN FOUND;
END;
$function$;

COMMENT ON FUNCTION public.mark_kit_viewed(text) IS
  'Registra a primeira abertura do link público do kit. Só grava quando viewed_at IS NULL, então reabrir o link é seguro. Telemetria: falha aqui nunca bloqueia a página.';

-- GUARD: SECURITY DEFINER sem EXECUTE para PUBLIC. Só anon e authenticated.
REVOKE ALL ON FUNCTION public.get_kit_public_by_token(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_kit_viewed(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_kit_public_by_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_kit_viewed(text) TO anon, authenticated;

-- A tabela deixa de ser órfã: o COMMENT antigo dizia "Nenhum no app".
COMMENT ON TABLE public.kit_share_tokens IS
  'Tokens públicos de compartilhamento de kits customizados. CONSUMIDA pelo app desde 18/12/2026: o vendedor gera o token no botão "Compartilhar kit" da biblioteca de kits e o cliente abre /kit/:token, que lê por get_kit_public_by_token (RPC anon-safe) e marca a abertura em mark_kit_viewed. Gatilhos: trg_owner__kit_share_tokens__seller_id, trg_validate_kit_share_token_status, trg_dispatch_webhook_kit_share. record_public_token_failure expira tokens ativos.';
