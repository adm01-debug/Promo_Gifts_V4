-- Coleção pública por token: a página /colecao-publica/:token volta a abrir sem login.
--
-- Causa: a página lia `collections` e `collection_items` direto como `anon`. As policies de
-- leitura pública existem, mas `anon` não tem GRANT em nenhuma das duas tabelas, então todo
-- cliente via "Link inválido ou expirado".
--
-- Por que RPC e não GRANT: `collections` guarda cliente (client_id, client_name) e dono
-- (user_id). A função monta a resposta campo a campo; o que não está escrito aqui não sai do
-- banco. Nenhum GRANT de tabela é concedido. Aditiva: só cria uma função.
--
-- Rollback: supabase/rollbacks/20270102100000_rollback.sql

CREATE OR REPLACE FUNCTION public.get_colecao_publica(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_col public.collections;
BEGIN
  -- Token curto nunca é válido: corta sondagem antes de tocar a tabela.
  IF p_token IS NULL OR pg_catalog.length(p_token) < 8 THEN
    RETURN NULL;
  END IF;

  -- Inexistente, expirado, despublicado ou excluído respondem igual (NULL), de propósito.
  SELECT * INTO v_col
  FROM public.collections c
  WHERE c.share_token = p_token
    AND c.is_public
    AND NOT c.is_deleted
    AND (c.share_expires_at IS NULL OR c.share_expires_at > pg_catalog.now())
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id',             v_col.id,
    'name',           v_col.name,
    'description',    v_col.description,
    'color',          v_col.icon_color,
    'icon',           v_col.icon,
    'shareExpiresAt', v_col.share_expires_at,
    'items', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id',           ci.id,
          'productId',    ci.product_id,
          'productName',  p.name,
          'colorName',    ci.color_name,
          'colorHex',     ci.color_hex,
          'thumbnailUrl', COALESCE(ci.thumbnail_url, p.primary_image_url),
          'priceAtSave',  ci.price_at_save,
          'notes',        ci.notes
        )
        ORDER BY ci.sort_order NULLS LAST, ci.created_at
      )
      FROM public.collection_items ci
      -- product_id é texto em collection_items; comparar como texto não falha em valor antigo.
      LEFT JOIN public.products p
        ON p.id::text = ci.product_id
       AND p.is_active
       AND p.is_deleted IS NOT TRUE
      WHERE ci.collection_id = v_col.id
    ), '[]'::jsonb)
  );
END;
$function$;

COMMENT ON FUNCTION public.get_colecao_publica(text) IS
  'Leitura anônima de uma coleção compartilhada (/colecao-publica/:token). SECURITY DEFINER porque collections e collection_items não têm, nem devem ter, GRANT para anon. Devolve só as chaves escritas no jsonb: cliente e dono da coleção ficam de fora.';

-- rls-helper: get_colecao_publica é RPC pública intencional, só leitura: exige o token do link e
-- devolve campos escolhidos (está em .security/secdef-anon-allowlist.json).
REVOKE ALL ON FUNCTION public.get_colecao_publica(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_colecao_publica(text) TO anon, authenticated;
