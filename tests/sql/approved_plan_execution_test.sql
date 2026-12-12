\set ON_ERROR_STOP on

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END $$;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), is_active boolean DEFAULT true,
  is_deleted boolean, secret_cost numeric
);
CREATE TABLE public.product_kit_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kit_product_id uuid NOT NULL
);
CREATE TABLE public.kit_component_print_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kit_component_id uuid NOT NULL,
  location_code text, location_name text, location_order integer,
  max_width numeric, max_height numeric, shape text, is_curved boolean,
  technique_order jsonb, is_active boolean DEFAULT true
);
CREATE VIEW public.v_kit_component_print_areas_public
WITH (security_invoker=true) AS
SELECT kpa.id, kpa.kit_component_id, kpa.location_code, kpa.location_name,
       kpa.location_order, kpa.max_width, kpa.max_height, kpa.shape,
       kpa.is_curved, kpa.technique_order
FROM public.kit_component_print_areas kpa
JOIN public.product_kit_components pkc ON pkc.id=kpa.kit_component_id
JOIN public.products p ON p.id=pkc.kit_product_id
WHERE kpa.is_active AND p.is_active AND p.is_deleted IS NOT TRUE;

\ir ../../supabase/migrations/20260829110000_kit_print_areas_anon_minimum_grant.sql
\ir ../../supabase/migrations/20260829114000_kit_print_areas_anon_complete_minimum_grant.sql

INSERT INTO public.products(id,is_active,is_deleted,secret_cost)
VALUES('01000000-0000-4000-8000-000000000001',true,false,999);
INSERT INTO public.product_kit_components(id,kit_product_id)
VALUES('02000000-0000-4000-8000-000000000001','01000000-0000-4000-8000-000000000001');
INSERT INTO public.kit_component_print_areas(id,kit_component_id,location_name,is_active)
VALUES('03000000-0000-4000-8000-000000000001','02000000-0000-4000-8000-000000000001','Frente',true);

SET ROLE anon;
SELECT count(*) AS anon_view_rows FROM public.v_kit_component_print_areas_public;
RESET ROLE;

DO $$ BEGIN
  IF has_column_privilege('anon','public.products','secret_cost','SELECT')
     OR has_table_privilege('anon','public.products','SELECT')
     OR has_table_privilege('anon','public.product_kit_components','SELECT')
     OR has_table_privilege('anon','public.kit_component_print_areas','SELECT') THEN
    RAISE EXCEPTION 'anon grant is broader than the view predicate';
  END IF;
END $$;

CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL);
CREATE TABLE public.seller_discount_limits (
  user_id uuid PRIMARY KEY, max_discount_percent numeric NOT NULL,
  approval_required_above numeric
);
CREATE TABLE public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_number text NOT NULL,
  client_id uuid, client_name text NOT NULL DEFAULT '', created_by uuid,
  seller_id uuid NOT NULL, organization_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft', subtotal numeric DEFAULT 0,
  discount_percent numeric DEFAULT 0, discount_amount numeric DEFAULT 0,
  negotiation_markup_percent numeric DEFAULT 0, total numeric DEFAULT 0,
  real_discount_percent numeric DEFAULT 0, version integer DEFAULT 1,
  discount_approval_status text, discount_approved_at timestamptz,
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  product_id uuid, product_sku text, product_name text NOT NULL,
  quantity integer NOT NULL, unit_price numeric NOT NULL, subtotal numeric NOT NULL,
  sort_order integer DEFAULT 0
);
CREATE TABLE public.quote_item_personalizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_item_id uuid NOT NULL REFERENCES public.quote_items(id) ON DELETE CASCADE,
  technique_id uuid, colors_count integer DEFAULT 1, positions_count integer DEFAULT 1,
  total_cost numeric DEFAULT 0
);
CREATE TABLE public.discount_approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_id uuid NOT NULL REFERENCES public.quotes(id),
  seller_id uuid NOT NULL, requested_discount_percent numeric NOT NULL,
  max_allowed_percent numeric NOT NULL, status text NOT NULL DEFAULT 'pending',
  admin_id uuid, admin_notes text, seller_notes text, responded_at timestamptz,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  valid_until timestamptz, quote_snapshot_hash text
);
CREATE UNIQUE INDEX uniq_dar_quote_pending
  ON public.discount_approval_requests(quote_id) WHERE status='pending';
CREATE TABLE public.quote_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_id uuid NOT NULL,
  user_id uuid NOT NULL, action text NOT NULL, field_changed text,
  old_value text, new_value text, description text NOT NULL,
  metadata jsonb DEFAULT '{}', created_at timestamptz DEFAULT now()
);
CREATE TABLE public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
  action text NOT NULL, resource_type text NOT NULL, resource_id text,
  request_id text, source text, status text, details jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.test_dar_audit (
  id bigint GENERATED ALWAYS AS IDENTITY, request_id uuid, event text
);
CREATE TABLE public.test_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY, request_id uuid, event text
);

CREATE OR REPLACE FUNCTION public.is_supervisor_or_above(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id=_user_id AND role IN ('supervisor','admin','dev'))
$$;

CREATE OR REPLACE FUNCTION public.compute_quote_snapshot_hash(_quote_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SET search_path TO public AS $$
DECLARE _value text;
BEGIN
  SELECT concat_ws('|', q.client_id, q.client_name, q.subtotal,
    q.discount_percent, q.discount_amount, q.negotiation_markup_percent, q.total,
    COALESCE((SELECT string_agg(concat_ws(':', qi.product_id, qi.product_sku,
      qi.quantity, qi.unit_price, qi.subtotal), '|' ORDER BY qi.sort_order, qi.product_id)
      FROM quote_items qi WHERE qi.quote_id=q.id), ''),
    COALESCE((SELECT string_agg(concat_ws(':', p.technique_id, p.colors_count,
      p.positions_count, p.total_cost), '|' ORDER BY qi.sort_order, p.technique_id)
      FROM quote_item_personalizations p JOIN quote_items qi ON qi.id=p.quote_item_id
      WHERE qi.quote_id=q.id), ''))
  INTO _value FROM quotes q WHERE q.id=_quote_id;
  RETURN md5(COALESCE(_value,''));
END $$;

CREATE OR REPLACE FUNCTION public.fn_quotes_validate_discount()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER trg_quotes_validate_discount BEFORE INSERT OR UPDATE ON public.quotes
FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_validate_discount();

-- Contratos mínimos dos RPCs de persistência usados pelos wrappers atômicos.
CREATE OR REPLACE FUNCTION public.create_quote_transactional(_quote jsonb, _items jsonb)
RETURNS public.quotes LANGUAGE plpgsql SET search_path TO public AS $$
DECLARE _saved public.quotes;
BEGIN
  INSERT INTO public.quotes(
    id,quote_number,client_name,seller_id,created_by,organization_id,status,
    subtotal,total,discount_percent,negotiation_markup_percent,real_discount_percent
  ) VALUES (
    COALESCE((_quote->>'id')::uuid,gen_random_uuid()),
    COALESCE(_quote->>'quote_number','Q-WRAPPER'),COALESCE(_quote->>'client_name','Cliente'),
    auth.uid(),auth.uid(),(_quote->>'organization_id')::uuid,
    COALESCE(_quote->>'status','draft'),COALESCE((_quote->>'subtotal')::numeric,100),
    COALESCE((_quote->>'total')::numeric,80),COALESCE((_quote->>'discount_percent')::numeric,20),
    COALESCE((_quote->>'negotiation_markup_percent')::numeric,0),
    COALESCE((_quote->>'real_discount_percent')::numeric,20)
  ) RETURNING * INTO _saved;
  RETURN _saved;
END $$;
CREATE OR REPLACE FUNCTION public.update_quote_transactional(
  _quote_id uuid,_quote_patch jsonb,_items jsonb,_expected_version integer DEFAULT NULL
) RETURNS public.quotes LANGUAGE plpgsql SET search_path TO public AS $$
DECLARE _saved public.quotes;
BEGIN
  UPDATE public.quotes SET
    status=COALESCE(_quote_patch->>'status',status),
    real_discount_percent=COALESCE((_quote_patch->>'real_discount_percent')::numeric,real_discount_percent),
    updated_at=now()
  WHERE id=_quote_id RETURNING * INTO STRICT _saved;
  RETURN _saved;
END $$;

CREATE OR REPLACE FUNCTION public.test_dar_events() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE _event text;
BEGIN
  IF TG_OP='INSERT' THEN _event := 'requested';
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN _event := NEW.status;
  ELSE RETURN NEW; END IF;
  INSERT INTO public.test_dar_audit(request_id,event) VALUES(NEW.id,_event);
  INSERT INTO public.test_notifications(request_id,event) VALUES(NEW.id,_event);
  RETURN NEW;
END $$;
CREATE TRIGGER trg_test_dar_events AFTER INSERT OR UPDATE ON public.discount_approval_requests
FOR EACH ROW EXECUTE FUNCTION public.test_dar_events();

\ir ../../supabase/migrations/20260829111000_discount_approval_transactional_integrity.sql
\ir ../../supabase/migrations/20260829112000_discount_approval_reuse_status.sql
\ir ../../supabase/migrations/20260829113000_discount_integrity_owner_and_reparent.sql
\ir ../../supabase/migrations/20260829115000_discount_approval_pending_reuse_and_markup_audit.sql
\ir ../../supabase/migrations/20260829120000_quote_save_with_discount_approval_transactional.sql
\ir ../../supabase/migrations/20260829121000_discount_approval_orphan_fail_closed.sql
\ir ../../supabase/migrations/20260829122000_discount_approval_responsible_seller_and_audit_correlation.sql
\ir ../../supabase/migrations/20260829123000_discount_approval_audit_exact_correlation.sql
-- Onda 4/5 — coluna version + trigger e a RPC com _expected_version:
-- os cenários de optimistic locking abaixo exigem estas definições.
\ir ../../supabase/migrations/20261005124500_discount_approval_requests_version.sql
\ir ../../supabase/migrations/20261005124503_discount_approval_expected_version.sql
-- Alcada maxima (approval_required_above) cobrada no servidor: as tres funcoes
-- partem dos corpos vigentes acima, entao todos os cenarios seguintes seguem
-- valendo (sem teto cadastrado nada muda).
\ir ../../supabase/migrations/20261206030000_alcada_maxima_desconto_no_servidor.sql
\ir ../../supabase/migrations/20261213100000_dar_expected_version_required.sql

INSERT INTO public.user_roles(user_id,role) VALUES
 ('10000000-0000-4000-8000-000000000010','admin');
INSERT INTO public.seller_discount_limits(user_id,max_discount_percent) VALUES
 ('10000000-0000-4000-8000-000000000001',10),
 ('10000000-0000-4000-8000-000000000002',5);

-- O wrapper cria quote e DAR na mesma chamada/transaction boundary.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT (public.create_quote_with_discount_approval_transactional(
  jsonb_build_object(
    'id','30000000-0000-4000-8000-000000000020',
    'quote_number','Q-WRAPPER','organization_id','20000000-0000-4000-8000-000000000001',
    'status','pending_approval','subtotal',100,'total',80,
    'discount_percent',20,'real_discount_percent',20
  ),'[]'::jsonb,'wrapper atomic')).id;
DO $$ BEGIN
  IF (SELECT status FROM quotes WHERE id='30000000-0000-4000-8000-000000000020')
       <> 'pending_approval'
     OR (SELECT count(*) FROM discount_approval_requests
         WHERE quote_id='30000000-0000-4000-8000-000000000020' AND status='pending') <> 1 THEN
    RAISE EXCEPTION 'atomic quote/request wrapper invariant failed';
  END IF;
END $$;

DO $$ BEGIN
  BEGIN
    DELETE FROM discount_approval_requests
    WHERE quote_id='30000000-0000-4000-8000-000000000020' AND status='pending';
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'pending DAR deletion should fail closed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT count(*) FROM discount_approval_requests
      WHERE quote_id='30000000-0000-4000-8000-000000000020' AND status='pending') <> 1 THEN
    RAISE EXCEPTION 'pending DAR deletion survived rollback';
  END IF;
END $$;

-- O criador pode solicitar para uma quote atribuída, mas limite e seller do
-- DAR são sempre os do vendedor responsável (seller_id).
BEGIN;
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent)
VALUES('30000000-0000-4000-8000-000000000022','Q-ASSIGNED','Cliente',
  '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001','pending_approval',100,80,20);
SELECT (public.request_discount_approval_transactional(
  '30000000-0000-4000-8000-000000000022','criador autorizado')).id;
COMMIT;
DO $$ BEGIN
  IF (SELECT seller_id FROM discount_approval_requests
      WHERE quote_id='30000000-0000-4000-8000-000000000022')
       <> '10000000-0000-4000-8000-000000000002'::uuid
     OR (SELECT max_allowed_percent FROM discount_approval_requests
         WHERE quote_id='30000000-0000-4000-8000-000000000022') <> 5 THEN
    RAISE EXCEPTION 'responsible seller/limit derivation failed';
  END IF;
END $$;

-- Sem desconto e gestores preservam as exceções do validador original, mesmo
-- sem seller_discount_limits.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent)
VALUES('30000000-0000-4000-8000-000000000010','Q-ZERO','Cliente',
  '10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003',
  '20000000-0000-4000-8000-000000000001','draft',100,100,0);
INSERT INTO public.quote_items(id,quote_id,product_name,product_sku,quantity,unit_price,subtotal)
VALUES('40000000-0000-4000-8000-000000000010',
  '30000000-0000-4000-8000-000000000010','Destino','DST-1',1,1,1);

SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent)
VALUES('30000000-0000-4000-8000-000000000011','Q-MANAGER','Cliente',
  '10000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000010',
  '20000000-0000-4000-8000-000000000001','pending',100,10,90);

-- Solicitação: deriva valores, é idempotente e produz eventos uma vez.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
BEGIN;
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent,discount_percent,negotiation_markup_percent)
VALUES('30000000-0000-4000-8000-000000000001','Q-1','Cliente',
  '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001','pending_approval',100,80,20,30,10);
INSERT INTO public.quote_items(id,quote_id,product_name,product_sku,quantity,unit_price,subtotal)
VALUES('40000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001','Caneta','CAN-1',10,10,100);
INSERT INTO public.quote_item_personalizations(
  id,quote_item_id,technique_id,colors_count,positions_count,total_cost
) VALUES (
  '50000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000001',2,1,25
);

-- Uma auditoria correlacionada de outra solicitação no mesmo minuto não pode
-- suprimir a auditoria da solicitação atual.
INSERT INTO public.admin_audit_log(
  user_id,action,resource_type,resource_id,request_id,details
) VALUES (
  '10000000-0000-4000-8000-000000000001','quote_negotiation_markup_applied','quote',
  '30000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',
  jsonb_build_object(
    'approval_request_id','70000000-0000-4000-8000-000000000001',
    'context','discount_approval_request'
  )
);

SELECT (public.request_discount_approval_transactional(
  '30000000-0000-4000-8000-000000000001','cliente estratégico')).id AS request_id \gset
SELECT (public.request_discount_approval_transactional(
  '30000000-0000-4000-8000-000000000001','retry')).id AS retry_id \gset
COMMIT;
SELECT set_config('app.test.request_id', :'request_id', false);
SELECT set_config('app.test.retry_id', :'retry_id', false);

DO $$ BEGIN
  IF current_setting('app.test.request_id') <> current_setting('app.test.retry_id') THEN
    RAISE EXCEPTION 'request retry not idempotent';
  END IF;
  IF (SELECT requested_discount_percent FROM discount_approval_requests
      WHERE id=current_setting('app.test.request_id')::uuid) <> 20
     OR (SELECT max_allowed_percent FROM discount_approval_requests
         WHERE id=current_setting('app.test.request_id')::uuid) <> 10 THEN
    RAISE EXCEPTION 'client-supplied values were not derived server-side';
  END IF;
  IF (SELECT count(*) FROM test_dar_audit
      WHERE request_id=current_setting('app.test.request_id')::uuid AND event='requested') <> 1
     OR (SELECT count(*) FROM test_notifications
         WHERE request_id=current_setting('app.test.request_id')::uuid AND event='requested') <> 1
     OR (SELECT count(*) FROM quote_history WHERE quote_id='30000000-0000-4000-8000-000000000001'
         AND action='discount_approval_requested') <> 1
     OR (SELECT count(*) FROM admin_audit_log
         WHERE request_id=current_setting('app.test.request_id')
           AND action='quote_negotiation_markup_applied') <> 1 THEN
    RAISE EXCEPTION 'request event cardinality mismatch';
  END IF;
  IF (SELECT count(*) FROM admin_audit_log
      WHERE resource_id='30000000-0000-4000-8000-000000000001'
        AND action='quote_negotiation_markup_applied') <> 2 THEN
    RAISE EXCEPTION 'distinct correlated markup audits were collapsed';
  END IF;
END $$;

-- Uma linha pending deixada pelo fallback legado é reutilizada sem duplicar,
-- reconcilia draft->pending_approval e recebe o audit de markup ausente.
SELECT set_config('request.jwt.claim.role','service_role',false);
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent,discount_percent,negotiation_markup_percent)
VALUES('30000000-0000-4000-8000-000000000012','Q-PENDING-REUSE','Cliente',
  '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001','draft',100,80,20,25,5);
INSERT INTO public.discount_approval_requests(
  quote_id,seller_id,requested_discount_percent,max_allowed_percent,status,quote_snapshot_hash
)
SELECT '30000000-0000-4000-8000-000000000012',
       '10000000-0000-4000-8000-000000000001',20,10,'pending',
       public.compute_quote_snapshot_hash('30000000-0000-4000-8000-000000000012')
RETURNING id AS pending_reuse_id \gset
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT (public.request_discount_approval_transactional(
  '30000000-0000-4000-8000-000000000012','retry legado')).id AS pending_reused_id \gset
SELECT set_config('app.test.pending_reuse_id', :'pending_reuse_id', false);
SELECT set_config('app.test.pending_reused_id', :'pending_reused_id', false);
DO $$ BEGIN
  IF current_setting('app.test.pending_reuse_id') <> current_setting('app.test.pending_reused_id')
     OR (SELECT status FROM quotes
         WHERE id='30000000-0000-4000-8000-000000000012') <> 'pending_approval'
     OR (SELECT count(*) FROM discount_approval_requests
         WHERE quote_id='30000000-0000-4000-8000-000000000012') <> 1
     OR (SELECT count(*) FROM admin_audit_log
         WHERE request_id=current_setting('app.test.pending_reuse_id')
           AND action='quote_negotiation_markup_applied') <> 1 THEN
    RAISE EXCEPTION 'pending reuse/status/markup audit invariant failed';
  END IF;
END $$;

-- Falha após INSERT do DAR reverte DAR, eventos e histórico.
SELECT set_config('request.jwt.claim.role','service_role',false);
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent)
VALUES('30000000-0000-4000-8000-000000000002','Q-2','Cliente',
  '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001','pending_approval',100,80,20);
SELECT set_config('request.jwt.claim.role','authenticated',false);
CREATE OR REPLACE FUNCTION public.test_fail_quote_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.test_fail_quote_update',true)='on' THEN
    RAISE EXCEPTION 'synthetic quote failure';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_test_fail_quote_update BEFORE UPDATE ON public.quotes
FOR EACH ROW EXECUTE FUNCTION public.test_fail_quote_update();

DO $$
DECLARE _injected boolean := false;
BEGIN
  PERFORM set_config('app.test_fail_quote_update','on',true);
  BEGIN
    PERFORM public.request_discount_approval_transactional(
      '30000000-0000-4000-8000-000000000002','must rollback');
  EXCEPTION WHEN raise_exception THEN _injected := true; END;
  IF NOT _injected THEN
    RAISE EXCEPTION 'failure injection did not fire';
  END IF;
  PERFORM set_config('app.test_fail_quote_update','off',true);
  IF EXISTS (SELECT 1 FROM discount_approval_requests WHERE quote_id='30000000-0000-4000-8000-000000000002')
     OR EXISTS (SELECT 1 FROM quote_history WHERE quote_id='30000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'request rollback left partial state';
  END IF;
END $$;

-- Aprovação e retry idempotente (mesmo autor E mesmas notas) não duplicam
-- evento/histórico; retry com notas divergentes é conflito (40001).
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
SELECT (public.respond_discount_approval_transactional(:'request_id',true,'ok', (SELECT version FROM discount_approval_requests WHERE id=:'request_id'))).status;
SELECT (public.respond_discount_approval_transactional(:'request_id',true,'ok', (SELECT version FROM discount_approval_requests WHERE id=:'request_id'))).status;
DO $$
DECLARE _conflicted boolean := false;
BEGIN
  BEGIN
    PERFORM public.respond_discount_approval_transactional(
      current_setting('app.test.request_id')::uuid,true,'retry',
      (SELECT version FROM discount_approval_requests WHERE id=current_setting('app.test.request_id')::uuid));
  EXCEPTION WHEN serialization_failure THEN _conflicted := true; END;
  IF NOT _conflicted THEN
    RAISE EXCEPTION 'divergent retry did not raise 40001';
  END IF;
END $$;
DO $$ BEGIN
  IF (SELECT status FROM quotes WHERE id='30000000-0000-4000-8000-000000000001') <> 'pending'
     OR (SELECT count(*) FROM test_dar_audit
         WHERE request_id=current_setting('app.test.request_id')::uuid AND event='approved') <> 1
     OR (SELECT count(*) FROM test_notifications
         WHERE request_id=current_setting('app.test.request_id')::uuid AND event='approved') <> 1
     OR (SELECT count(*) FROM quote_history WHERE quote_id='30000000-0000-4000-8000-000000000001'
         AND action='discount_approved') <> 1 THEN
    RAISE EXCEPTION 'approval idempotency/cardinality mismatch';
  END IF;
END $$;

-- Reutilização de aprovação válida também reconcilia pending_approval->pending,
-- sem criar um novo DAR nem novo histórico.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
BEGIN;
UPDATE quotes SET status='pending_approval'
WHERE id='30000000-0000-4000-8000-000000000001';
SELECT (public.request_discount_approval_transactional(
  '30000000-0000-4000-8000-000000000001','reuse')).id AS reused_id \gset
COMMIT;
SELECT set_config('app.test.reused_id', :'reused_id', false);
DO $$ BEGIN
  IF current_setting('app.test.reused_id')::uuid <> current_setting('app.test.request_id')::uuid
     OR (SELECT status FROM quotes WHERE id='30000000-0000-4000-8000-000000000001') <> 'pending'
     OR (SELECT count(*) FROM discount_approval_requests
         WHERE quote_id='30000000-0000-4000-8000-000000000001') <> 1
     OR (SELECT count(*) FROM quote_history
         WHERE quote_id='30000000-0000-4000-8000-000000000001'
           AND action='discount_approval_requested') <> 1
     OR (SELECT count(*) FROM admin_audit_log
         WHERE request_id=current_setting('app.test.request_id')
           AND action='quote_negotiation_markup_applied') <> 1 THEN
    RAISE EXCEPTION 'approved snapshot reuse did not reconcile quote idempotently';
  END IF;
END $$;

-- Aprovações legadas sem expiração continuam válidas. Snapshot final:
-- delete/reinsert idêntico passa; mudança financeira reverte.
UPDATE discount_approval_requests SET valid_until=NULL
WHERE id=current_setting('app.test.request_id')::uuid;
BEGIN;
DELETE FROM quote_items WHERE quote_id='30000000-0000-4000-8000-000000000001';
INSERT INTO quote_items(id,quote_id,product_name,product_sku,quantity,unit_price,subtotal)
VALUES('40000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001','Caneta','CAN-1',10,10,100);
INSERT INTO quote_item_personalizations(
  id,quote_item_id,technique_id,colors_count,positions_count,total_cost
) VALUES (
  '50000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000001',2,1,25
);
SET CONSTRAINTS ALL IMMEDIATE;
COMMIT;

DO $$ BEGIN
  BEGIN
    UPDATE quote_items SET unit_price=11, subtotal=110
    WHERE quote_id='30000000-0000-4000-8000-000000000001';
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'changed final snapshot should fail';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF EXISTS (SELECT 1 FROM quote_items
             WHERE quote_id='30000000-0000-4000-8000-000000000001' AND unit_price=11) THEN
    RAISE EXCEPTION 'changed item survived rollback';
  END IF;
END $$;

-- Reparent deve validar o pai antigo e o novo. Alterar o pai antigo aprovado
-- por item ou personalização é revertido.
DO $$ BEGIN
  BEGIN
    UPDATE quote_items SET quote_id='30000000-0000-4000-8000-000000000010'
    WHERE id='40000000-0000-4000-8000-000000000001';
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'item reparent should invalidate old approved quote';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT quote_id FROM quote_items WHERE id='40000000-0000-4000-8000-000000000001')
     <> '30000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'item reparent survived rollback';
  END IF;

  BEGIN
    UPDATE quote_item_personalizations
    SET quote_item_id='40000000-0000-4000-8000-000000000010'
    WHERE id='50000000-0000-4000-8000-000000000001';
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'personalization reparent should invalidate old approved quote';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT quote_item_id FROM quote_item_personalizations
      WHERE id='50000000-0000-4000-8000-000000000001')
     <> '40000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'personalization reparent survived rollback';
  END IF;
END $$;

-- Rejeição transacional libera somente pending_approval->draft e mantém o
-- snapshot rejeitado imutável.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
BEGIN;
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent)
VALUES('30000000-0000-4000-8000-000000000003','Q-3','Cliente',
  '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001','pending_approval',100,80,20);
INSERT INTO quote_items(quote_id,product_name,product_sku,quantity,unit_price,subtotal)
VALUES('30000000-0000-4000-8000-000000000003','Agenda','AG-1',10,10,100);
SELECT (public.request_discount_approval_transactional(
  '30000000-0000-4000-8000-000000000003','rejeitar')).id AS reject_id \gset
COMMIT;
SELECT set_config('app.test.reject_id', :'reject_id', false);
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
SELECT (public.respond_discount_approval_transactional(:'reject_id',false,'acima da política',
  (SELECT version FROM discount_approval_requests WHERE id=:'reject_id'))).status;

DO $$ BEGIN
  IF (SELECT status FROM quotes WHERE id='30000000-0000-4000-8000-000000000003') <> 'draft' THEN
    RAISE EXCEPTION 'rejection did not move quote to draft';
  END IF;
  BEGIN
    UPDATE quotes SET total=70 WHERE id='30000000-0000-4000-8000-000000000003';
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'financial mutation after rejection should fail';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

-- Vendedor não pode decidir; gestor não pode trocar decisão terminal.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.respond_discount_approval_transactional(
      current_setting('app.test.request_id')::uuid,false,'forged',
      (SELECT version FROM discount_approval_requests WHERE id=current_setting('app.test.request_id')::uuid));
    RAISE EXCEPTION 'seller decision should fail';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.respond_discount_approval_transactional(
      current_setting('app.test.request_id')::uuid,false,'conflict',
      (SELECT version FROM discount_approval_requests WHERE id=current_setting('app.test.request_id')::uuid));
    RAISE EXCEPTION 'conflicting terminal decision should fail';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

-- ── Onda 5 — contrato _expected_version (revisão Onda 4) ───────────────
-- (a) versão observada correta → decisão aprovada.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT (public.create_quote_with_discount_approval_transactional(
  jsonb_build_object(
    'id','30000000-0000-4000-8000-000000000030',
    'quote_number','Q-VERSION','organization_id','20000000-0000-4000-8000-000000000001',
    'status','pending_approval','subtotal',100,'total',80,
    'discount_percent',20,'real_discount_percent',20
  ),'[]'::jsonb,'version contract')).id;
SELECT id AS vreq_id, version AS vreq_v FROM discount_approval_requests
  WHERE quote_id='30000000-0000-4000-8000-000000000030' AND status='pending' \gset
-- psql não substitui :'var' dentro de blocos DO $$ — materializa via GUC.
SELECT set_config('app.test.vreq_id', :'vreq_id', false);
SELECT set_config('app.test.vreq_v', :'vreq_v', false);

SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
SELECT (public.respond_discount_approval_transactional(
  :'vreq_id', true, 'ok', :vreq_v)).status;
DO $$ BEGIN
  IF (SELECT status FROM discount_approval_requests
      WHERE id=current_setting('app.test.vreq_id')::uuid) <> 'approved' THEN
    RAISE EXCEPTION 'decision with matching expected_version did not approve';
  END IF;
END $$;

-- (b) retry idêntico com a versão pré-decisão é tolerado (versão atual =
-- esperada+1, produzida pela própria decisão).
SELECT (public.respond_discount_approval_transactional(
  :'vreq_id', true, 'ok', :vreq_v)).status;

-- (c) alteração pós-decisão bumpa version de novo → o mesmo retry deixa
-- de ser tolerado e vira conflito 40001 (finding: replay escondia
-- alterações posteriores à decisão).
UPDATE discount_approval_requests SET seller_notes='editado depois da decisão'
  WHERE id=current_setting('app.test.vreq_id')::uuid;
DO $$ BEGIN
  BEGIN
    PERFORM public.respond_discount_approval_transactional(
      current_setting('app.test.vreq_id')::uuid, true, 'ok',
      current_setting('app.test.vreq_v')::integer);
    RAISE EXCEPTION 'stale replay after post-decision edit should fail';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
END $$;

-- (d) decisão com versão defasada numa solicitação ainda pendente →
-- 40001 (concorrência real); com a versão correta passa.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT (public.create_quote_with_discount_approval_transactional(
  jsonb_build_object(
    'id','30000000-0000-4000-8000-000000000031',
    'quote_number','Q-VERSION2','organization_id','20000000-0000-4000-8000-000000000001',
    'status','pending_approval','subtotal',100,'total',80,
    'discount_percent',20,'real_discount_percent',20
  ),'[]'::jsonb,'version stale')).id;
SELECT id AS vreq2_id, version AS vreq2_v FROM discount_approval_requests
  WHERE quote_id='30000000-0000-4000-8000-000000000031' AND status='pending' \gset
SELECT set_config('app.test.vreq2_id', :'vreq2_id', false);
SELECT set_config('app.test.vreq2_v', :'vreq2_v', false);

SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.respond_discount_approval_transactional(
      current_setting('app.test.vreq2_id')::uuid, true, 'ok',
      current_setting('app.test.vreq2_v')::integer + 5);
    RAISE EXCEPTION 'stale expected_version should fail';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
END $$;
SELECT (public.respond_discount_approval_transactional(
  :'vreq2_id', true, 'ok', :vreq2_v)).status;
DO $$ BEGIN
  IF (SELECT status FROM discount_approval_requests
      WHERE id=current_setting('app.test.vreq2_id')::uuid) <> 'approved' THEN
    RAISE EXCEPTION 'decision with correct expected_version did not approve';
  END IF;
END $$;

-- Alcada maxima: acima de approval_required_above nem a aprovacao libera.
INSERT INTO public.seller_discount_limits(user_id,max_discount_percent,approval_required_above)
VALUES ('10000000-0000-4000-8000-000000000004',10,30);
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
DO $$ BEGIN
  -- INSERT direto acima do teto cai no trigger, mesmo como pending_approval.
  BEGIN
    INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
      status,subtotal,total,real_discount_percent)
    VALUES('30000000-0000-4000-8000-000000000040','Q-CAP-OVER','Cliente',
      '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004',
      '20000000-0000-4000-8000-000000000001','pending_approval',100,60,40);
    RAISE EXCEPTION 'quote above hard cap should fail';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM NOT LIKE '%alcada maxima%' THEN
      RAISE EXCEPTION 'unexpected error above hard cap: %', SQLERRM;
    END IF;
  END;
END $$;

-- Entre o limite do vendedor e o teto o fluxo de aprovacao segue normal.
BEGIN;
INSERT INTO public.quotes(id,quote_number,client_name,seller_id,created_by,organization_id,
  status,subtotal,total,real_discount_percent)
VALUES('30000000-0000-4000-8000-000000000041','Q-CAP-OK','Cliente',
  '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004',
  '20000000-0000-4000-8000-000000000001','pending_approval',100,80,20);
SELECT (public.request_discount_approval_transactional(
  '30000000-0000-4000-8000-000000000041','dentro do teto')).id;
COMMIT;
DO $$ BEGIN
  IF (SELECT count(*) FROM discount_approval_requests
      WHERE quote_id='30000000-0000-4000-8000-000000000041' AND status='pending') <> 1 THEN
    RAISE EXCEPTION 'request below hard cap should be created';
  END IF;
  -- Teto reduzido depois do pedido: nova gravacao do orcamento e barrada.
  UPDATE public.seller_discount_limits SET approval_required_above = 15
  WHERE user_id = '10000000-0000-4000-8000-000000000004';
  BEGIN
    UPDATE public.quotes SET total = 79
    WHERE id = '30000000-0000-4000-8000-000000000041';
    RAISE EXCEPTION 'update above lowered hard cap should fail';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM NOT LIKE '%alcada maxima%' THEN
      RAISE EXCEPTION 'unexpected error after lowering cap: %', SQLERRM;
    END IF;
  END;
  -- RPC de solicitacao tambem recusa acima do teto.
  BEGIN
    PERFORM public.request_discount_approval_transactional(
      '30000000-0000-4000-8000-000000000041','acima do teto');
    RAISE EXCEPTION 'request above hard cap should fail';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM NOT LIKE '%alcada maxima%' THEN
      RAISE EXCEPTION 'unexpected RPC error above hard cap: %', SQLERRM;
    END IF;
  END;
-- (e) L632: decisao sem a versao lida e recusada com 40001 (o contrato
-- deixou de tolerar NULL) e nada e gravado.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT (public.create_quote_with_discount_approval_transactional(
  jsonb_build_object(
    'id','30000000-0000-4000-8000-000000000032',
    'quote_number','Q-VERSION3','organization_id','20000000-0000-4000-8000-000000000001',
    'status','pending_approval','subtotal',100,'total',80,
    'discount_percent',20,'real_discount_percent',20
  ),'[]'::jsonb,'version required')).id;
SELECT id AS vreq3_id FROM discount_approval_requests
  WHERE quote_id='30000000-0000-4000-8000-000000000032' AND status='pending' \gset
SELECT set_config('app.test.vreq3_id', :'vreq3_id', false);

SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.respond_discount_approval_transactional(
      current_setting('app.test.vreq3_id')::uuid, true, 'ok');
    RAISE EXCEPTION 'decision without expected_version should fail';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
END $$;
DO $$ BEGIN
  IF (SELECT status FROM discount_approval_requests
      WHERE id=current_setting('app.test.vreq3_id')::uuid) <> 'pending' THEN
    RAISE EXCEPTION 'decision without expected_version changed the request';
  END IF;
END $$;

SELECT 'approved plan database scenarios: PASS' AS result;
