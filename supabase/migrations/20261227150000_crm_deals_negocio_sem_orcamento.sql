-- ============================================================================
-- CRM interno: negocio SEM orcamento (substituto do deal avulso do Bitrix24).
--
-- Lacuna medida em 24/12/2026 sobre a `main` (`a34677b5ae`):
--   `crm_deals.quote_id uuid NOT NULL UNIQUE REFERENCES quotes(id) ON DELETE CASCADE`
-- (20261221120000_crm_deals_quote_sync.sql:25)
--
-- Duas consequencias:
--   1. Todo negocio PRECISA nascer de um orcamento. No Bitrix o vendedor abria
--      deal avulso (prospeccao, indicacao, renovacao) sem proposta; aqui nao.
--   2. ON DELETE CASCADE: apagar o orcamento apagava o negocio e o historico
--      do funil junto.
--
-- O que esta migration faz:
--   * `quote_id` passa a ser NULAVEL (negocio avulso nao tem orcamento);
--   * `source` diferencia a origem (`promo_gifts` = veio do orcamento;
--     `manual` = criado pelo vendedor no CRM);
--   * CHECK: `quote_id` NULL so e aceito quando `source = 'manual'`;
--   * troca do UNIQUE de coluna por indice unico PARCIAL (NULL nao colide e o
--     orcamento continua 1:1);
--   * FK passa de ON DELETE CASCADE para ON DELETE SET NULL + trigger BEFORE
--     que marca o negocio como manual: o negocio sobrevive ao orcamento
--     (guarda cliente e valor no proprio registro);
--   * `fn_create_crm_deal`: RPC de criacao manual (antes so existia o envio
--     do orcamento, nao havia como abrir negocio do zero);
--   * `fn_sync_quote_to_crm` reescrita para o indice parcial, mantendo a
--     regra de `stage_source` criada em 20261227000000.
--
-- Aditiva e idempotente: nao apaga linha, nao recria a tabela.
-- Rollback: supabase/rollbacks/20261227150000_rollback.sql
-- ============================================================================

BEGIN;

-- 1. Negocio avulso nao tem orcamento.
ALTER TABLE public.crm_deals
  ALTER COLUMN quote_id DROP NOT NULL;

-- 2. O indice parcial precisa existir ANTES de derrubar a UNIQUE de coluna,
--    senao ha uma janela sem unicidade do orcamento.
CREATE UNIQUE INDEX IF NOT EXISTS crm_deals_quote_id_unique
  ON public.crm_deals (quote_id)
  WHERE quote_id IS NOT NULL;

ALTER TABLE public.crm_deals
  DROP CONSTRAINT IF EXISTS crm_deals_quote_id_key;

-- 3. ON DELETE CASCADE -> SET NULL (o negocio nao morre com o orcamento).
ALTER TABLE public.crm_deals
  DROP CONSTRAINT IF EXISTS crm_deals_quote_id_fkey;

ALTER TABLE public.crm_deals
  ADD CONSTRAINT crm_deals_quote_id_fkey
  FOREIGN KEY (quote_id) REFERENCES public.quotes(id) ON DELETE SET NULL;

-- 4. Origem e rastro do orcamento removido.
ALTER TABLE public.crm_deals
  ADD COLUMN IF NOT EXISTS quote_deleted_at timestamptz DEFAULT NULL;

COMMENT ON COLUMN public.crm_deals.quote_deleted_at IS
  'Preenchido quando o orcamento de origem foi apagado e o negocio foi preservado (quote_id virou NULL e source virou manual).';

COMMENT ON COLUMN public.crm_deals.source IS
  'promo_gifts = criado pelo envio do orcamento ao CRM; manual = criado pelo vendedor direto no CRM (inclusive negocio que sobreviveu ao orcamento apagado).';

COMMENT ON TABLE public.crm_deals IS
  'Negocio (deal) do CRM interno da Promo Brindes. Substituto do deal do Bitrix24. Nasce de um orcamento (quote_id preenchido) ou avulso (quote_id NULL, source = manual).';

-- 5. A regra que amarra as duas colunas.
ALTER TABLE public.crm_deals
  DROP CONSTRAINT IF EXISTS crm_deals_quote_ou_manual_ck;

ALTER TABLE public.crm_deals
  ADD CONSTRAINT crm_deals_quote_ou_manual_ck
  CHECK (quote_id IS NOT NULL OR source = 'manual');

-- 6. Guarda: o negocio NAO morre com o orcamento.
--    A FK ON DELETE SET NULL roda antes de qualquer trigger AFTER, e o CHECK
--    acima exige `source = 'manual'` quando `quote_id` e NULL. Sem esta guarda
--    o proprio SET NULL e barrado e o DELETE do orcamento FALHA (medido em
--    Postgres 17). O trigger BEFORE ajusta `source`/`quote_deleted_at` na
--    mesma linha, antes da FK escrever o NULL.
CREATE OR REPLACE FUNCTION public.fn_crm_deal_preserva_orcamento_removido()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  NEW.source := 'manual';
  -- Sem orcamento a etapa nao pode continuar dizendo que veio de um ('quote'),
  -- senao o negocio fica com dono de etapa fantasma.
  NEW.stage_source := 'manual';
  NEW.quote_deleted_at := coalesce(NEW.quote_deleted_at, now());
  NEW.quote_number := coalesce(NEW.quote_number, OLD.quote_number);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.fn_crm_deal_preserva_orcamento_removido() IS
  'Quando o orcamento de origem e apagado (FK SET NULL), marca o negocio como manual e registra a data, para o negocio nao morrer com o orcamento.';

DROP TRIGGER IF EXISTS trg_crm_deal_preserva_orcamento ON public.crm_deals;
CREATE TRIGGER trg_crm_deal_preserva_orcamento
  BEFORE UPDATE OF quote_id ON public.crm_deals
  FOR EACH ROW
  WHEN (OLD.quote_id IS NOT NULL AND NEW.quote_id IS NULL)
  EXECUTE FUNCTION public.fn_crm_deal_preserva_orcamento_removido();

-- 7. RLS: nenhuma policy nova. O negocio manual nasce com
--    seller_id = created_by = auth.uid(), que a policy `crm_deals_select_linked`
--    ja cobre sem tocar em `quotes`.

-- ---------------------------------------------------------------------------
-- Apoio: validacao do estagio (mesma lista do CHECK da tabela)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_crm_stage(p_stage text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT p_stage = ANY (ARRAY[
    'new', 'qualified', 'proposal_sent', 'negotiation', 'won', 'lost'
  ]);
$$;

COMMENT ON FUNCTION public.is_crm_stage(text) IS
  'Lista valida de estagio de crm_deals (mesma do CHECK da tabela).';

GRANT EXECUTE ON FUNCTION public.is_crm_stage(text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RPC de criacao manual do negocio (substituto do "adicionar deal" do Bitrix)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_create_crm_deal(
  p_title text,
  p_client_id uuid DEFAULT NULL,
  p_client_name text DEFAULT NULL,
  p_client_company text DEFAULT NULL,
  p_client_email text DEFAULT NULL,
  p_client_phone text DEFAULT NULL,
  p_amount numeric DEFAULT 0,
  p_stage text DEFAULT 'new',
  p_seller_id uuid DEFAULT NULL,
  p_organization_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_stage text := coalesce(nullif(btrim(p_stage), ''), 'new');
  v_seller uuid;
  v_deal public.crm_deals%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_AUTENTICADO',
      'error', 'Sessão sem usuário autenticado.');
  END IF;

  IF v_title = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'TITULO_OBRIGATORIO',
      'error', 'Informe o título do negócio.');
  END IF;

  IF p_amount IS NOT NULL AND p_amount < 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALOR_INVALIDO',
      'error', 'O valor do negócio não pode ser negativo.');
  END IF;

  IF NOT public.is_crm_stage(v_stage) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ESTAGIO_INVALIDO',
      'error', format('Estágio inválido: %s.', v_stage));
  END IF;

  -- Vendedor: quem cria e dono do negocio; um gestor pode atribuir a outro.
  v_seller := v_uid;
  IF p_seller_id IS NOT NULL AND p_seller_id <> v_uid THEN
    IF NOT (
      public.is_admin_or_above(v_uid)
      OR public.is_coord_or_above(v_uid)
      OR public.is_supervisor_or_above(v_uid)
    ) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'SEM_PERMISSAO',
        'error', 'Você só pode criar negócio para você mesmo.');
    END IF;
    v_seller := p_seller_id;
  END IF;

  -- Quote NULL so passa pelo CHECK com source = 'manual' e stage_source
  -- 'manual': a etapa do negocio avulso e do vendedor, nao de um orcamento.
  INSERT INTO public.crm_deals (
    quote_id, organization_id, title, stage, status, amount, currency,
    client_id, client_name, client_company, client_email, client_phone,
    seller_id, source, stage_source, created_by, last_synced_at, closed_at
  ) VALUES (
    NULL, p_organization_id, v_title, v_stage,
    CASE v_stage WHEN 'won' THEN 'won' WHEN 'lost' THEN 'lost' ELSE 'open' END,
    coalesce(p_amount, 0), 'BRL',
    p_client_id, nullif(btrim(coalesce(p_client_name, '')), ''),
    nullif(btrim(coalesce(p_client_company, '')), ''),
    nullif(btrim(coalesce(p_client_email, '')), ''),
    nullif(btrim(coalesce(p_client_phone, '')), ''),
    v_seller, 'manual', 'manual', v_uid, now(),
    CASE WHEN v_stage IN ('won', 'lost') THEN now() ELSE NULL END
  )
  RETURNING * INTO v_deal;

  RETURN jsonb_build_object('ok', true, 'deal_id', v_deal.id,
    'deal_number', v_deal.deal_number, 'stage', v_deal.stage,
    'status', v_deal.status, 'stage_source', v_deal.stage_source);
END;
$$;

COMMENT ON FUNCTION public.fn_create_crm_deal(text, uuid, text, text, text, text, numeric, text, uuid, uuid) IS
  'Cria negocio avulso no CRM interno (sem orcamento). Substituto do "adicionar deal" do Bitrix24.';

REVOKE ALL ON FUNCTION public.fn_create_crm_deal(text, uuid, text, text, text, text, numeric, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_create_crm_deal(text, uuid, text, text, text, text, numeric, text, uuid, uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RPC de envio do orcamento: reescrita para conviver com o indice parcial.
-- A versao de 20261227000000 usava ON CONFLICT (quote_id), que so funciona com
-- UNIQUE de COLUNA; com o indice parcial o Postgres responde "there is no
-- unique or exclusion constraint matching the ON CONFLICT specification" e o
-- "Enviar ao CRM" pararia de funcionar (medido em Postgres 17). O corpo abaixo
-- e o mesmo daquela versao (preserva a regra de stage_source), trocando o
-- upsert por SELECT ... FOR UPDATE + UPDATE/INSERT.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_sync_quote_to_crm(
  p_quote_id uuid,
  p_pdf_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_quote public.quotes%ROWTYPE;
  v_deal public.crm_deals%ROWTYPE;
  v_items integer;
  v_stage text;
  v_status text;
  v_title text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_AUTENTICADO',
      'error', 'Sessão sem usuário autenticado.');
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_ENCONTRADO',
      'error', 'Orçamento não encontrado.');
  END IF;

  -- coalesce: assigned_to/created_by podem ser NULL; sem isso a comparacao
  -- vira NULL, o NOT vira NULL e o IF nao dispara (qualquer um enviaria).
  IF NOT (
    public.is_admin_or_above(v_uid)
    OR public.is_coord_or_above(v_uid)
    OR public.is_supervisor_or_above(v_uid)
    OR coalesce(v_quote.seller_id = v_uid, false)
    OR coalesce(v_quote.created_by = v_uid, false)
    OR coalesce(v_quote.assigned_to = v_uid, false)
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SEM_PERMISSAO',
      'error', 'Você não tem permissão para enviar este orçamento ao CRM.');
  END IF;

  SELECT count(*) INTO v_items FROM public.quote_items WHERE quote_id = p_quote_id;
  IF v_items = 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SEM_ITENS',
      'error', 'Orçamento sem itens: adicione produtos antes de enviar ao CRM.');
  END IF;

  v_stage := CASE v_quote.status
    WHEN 'draft' THEN 'new'
    WHEN 'pending' THEN 'proposal_sent'
    WHEN 'pending_approval' THEN 'qualified'
    WHEN 'sent' THEN 'proposal_sent'
    WHEN 'viewed' THEN 'negotiation'
    WHEN 'approved' THEN 'won'
    WHEN 'converted' THEN 'won'
    WHEN 'rejected' THEN 'lost'
    WHEN 'cancelled' THEN 'lost'
    WHEN 'expired' THEN 'lost'
    ELSE 'new'
  END;
  v_status := CASE v_stage WHEN 'won' THEN 'won' WHEN 'lost' THEN 'lost' ELSE 'open' END;

  v_title := 'Orçamento ' || coalesce(
    nullif(btrim(v_quote.quote_number), ''),
    left(v_quote.id::text, 8)
  ) || ' — ' || coalesce(
    nullif(btrim(v_quote.client_company), ''),
    nullif(btrim(v_quote.client_name), ''),
    'Cliente'
  );

  -- Upsert sem ON CONFLICT: o 1:1 do orcamento e um indice PARCIAL
  -- (`crm_deals_quote_id_unique ... WHERE quote_id IS NOT NULL`) e o Postgres
  -- nao infere indice parcial por `ON CONFLICT (quote_id)`. SELECT ... FOR
  -- UPDATE serializa dois envios simultaneos do mesmo orcamento.
  SELECT * INTO v_deal
  FROM public.crm_deals
  WHERE quote_id = p_quote_id
  FOR UPDATE;

  IF FOUND THEN
    -- Mesma regra do upsert anterior: etapa manual sobrevive enquanto o
    -- orcamento segue aberto; o fechamento do orcamento prevalece.
    DECLARE
      v_preserva boolean := (v_deal.stage_source = 'manual' AND v_status = 'open');
      v_novo_stage text := CASE WHEN v_preserva THEN v_deal.stage ELSE v_stage END;
      v_novo_status text := CASE WHEN v_preserva THEN v_deal.status ELSE v_status END;
    BEGIN
      UPDATE public.crm_deals SET
        organization_id = v_quote.organization_id,
        title = v_title,
        stage = v_novo_stage,
        status = v_novo_status,
        stage_source = CASE WHEN v_preserva THEN 'manual' ELSE 'quote' END,
        amount = coalesce(v_quote.total, 0),
        currency = 'BRL',
        quote_number = v_quote.quote_number,
        client_id = v_quote.client_id,
        contact_id = v_quote.contact_id,
        client_name = v_quote.client_name,
        client_company = v_quote.client_company,
        client_email = v_quote.client_email,
        client_phone = v_quote.client_phone,
        seller_id = coalesce(v_quote.seller_id, v_quote.created_by),
        pdf_url = coalesce(nullif(btrim(coalesce(p_pdf_url, '')), ''), public.crm_deals.pdf_url),
        -- Reenvio explicito do orcamento reviva um negocio soft-deletado.
        deleted_at = NULL,
        updated_at = now(),
        last_synced_at = now(),
        closed_at = CASE
          WHEN v_novo_status = 'open' THEN NULL
          ELSE coalesce(public.crm_deals.closed_at, now())
        END
      WHERE id = v_deal.id
      RETURNING * INTO v_deal;
    END;
  ELSE
    INSERT INTO public.crm_deals (
      quote_id, organization_id, title, stage, status, amount, currency,
      quote_number, client_id, contact_id, client_name, client_company,
      client_email, client_phone, seller_id, pdf_url, created_by, last_synced_at,
      stage_source, source
    ) VALUES (
      v_quote.id, v_quote.organization_id, v_title, v_stage, v_status,
      coalesce(v_quote.total, 0), 'BRL',
      v_quote.quote_number, v_quote.client_id, v_quote.contact_id,
      v_quote.client_name, v_quote.client_company, v_quote.client_email,
      v_quote.client_phone, coalesce(v_quote.seller_id, v_quote.created_by),
      nullif(btrim(coalesce(p_pdf_url, '')), ''), v_uid, now(), 'quote',
      'promo_gifts'
    )
    RETURNING * INTO v_deal;
  END IF;

  -- Itens removidos do orçamento saem do negócio.
  DELETE FROM public.crm_deal_items d
  WHERE d.deal_id = v_deal.id
    AND (
      d.quote_item_id IS NULL
      OR NOT EXISTS (
        SELECT 1 FROM public.quote_items qi
        WHERE qi.id = d.quote_item_id AND qi.quote_id = p_quote_id
      )
    );

  INSERT INTO public.crm_deal_items (
    deal_id, quote_item_id, product_id, product_sku, product_name,
    color_name, quantity, unit_price, subtotal
  )
  SELECT
    v_deal.id, qi.id, qi.product_id, qi.product_sku, qi.product_name,
    qi.color_name, greatest(coalesce(qi.quantity, 1), 1),
    coalesce(qi.unit_price, 0),
    coalesce(qi.subtotal, coalesce(qi.unit_price, 0) * greatest(coalesce(qi.quantity, 1), 1))
  FROM public.quote_items qi
  WHERE qi.quote_id = p_quote_id
  ON CONFLICT (deal_id, quote_item_id) DO UPDATE SET
    product_id = EXCLUDED.product_id,
    product_sku = EXCLUDED.product_sku,
    product_name = EXCLUDED.product_name,
    color_name = EXCLUDED.color_name,
    quantity = EXCLUDED.quantity,
    unit_price = EXCLUDED.unit_price,
    subtotal = EXCLUDED.subtotal;

  -- synced_to_bitrix e mantido como espelho de "sincronizado com o CRM":
  -- chips/relatorios da tela de orcamentos dependem da coluna e continuam
  -- funcionando com o CRM interno, sem leitura de coluna legada do Bitrix.
  UPDATE public.quotes
    SET crm_deal_id = v_deal.id,
        crm_synced_at = now(),
        synced_to_bitrix = true
  WHERE id = p_quote_id;

  RETURN jsonb_build_object(
    'ok', true,
    'deal_id', v_deal.id,
    'deal_number', v_deal.deal_number,
    'stage', v_deal.stage,
    'status', v_deal.status,
    'quote_id', p_quote_id,
    'quote_number', v_deal.quote_number,
    'message', format('Orçamento enviado ao CRM Promo (negócio #%s)', v_deal.deal_number)
  );
END;
$$;

COMMENT ON FUNCTION public.fn_sync_quote_to_crm(uuid, text) IS
  'Envia (ou reenvia) o orcamento ao CRM interno: cria/atualiza crm_deals + crm_deal_items e grava quotes.crm_deal_id. Substituto de sync-quote-bitrix.';

REVOKE ALL ON FUNCTION public.fn_sync_quote_to_crm(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_sync_quote_to_crm(uuid, text) TO authenticated, service_role;

COMMIT;