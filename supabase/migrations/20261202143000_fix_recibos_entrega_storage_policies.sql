-- Migration: 20261202143000_fix_recibos_entrega_storage_policies
-- Rollback: supabase/rollbacks/20261202143000_rollback.sql
--
-- Fecha uma superfície de escrita aberta no bucket privado `recibos-entrega`.
--
-- ESTADO MEDIDO em produção (doufsxqlfjyuvxuezpln) em 2026-12-02, somente
-- leitura:
--
--   storage.buckets: recibos-entrega, public = false
--   storage.objects onde bucket_id='recibos-entrega': 0 objetos
--   pg_policies (schema storage, table objects) que citam o bucket:
--     recibos_authenticated_write  INSERT  {authenticated,service_role}
--       with_check = (bucket_id = 'recibos-entrega'::text)
--     recibos_authenticated_update UPDATE  {authenticated,service_role}
--       qual = with_check = (bucket_id = 'recibos-entrega'::text)
--   Nenhuma policy de SELECT cita o bucket.
--
-- CORREÇÃO DE DOIS ACHADOS ANTERIORES, os dois conferidos em réplica
-- PostgreSQL 16.15 antes de escrever esta migration:
--
-- 1. A revalidação dos P1 descreveu isto como "o comprovante sobe mas não
--    aparece em tela, e qualquer um pode sobrescrever o recibo de outro
--    cliente". NÃO é isso. `grep -rn recibos-entrega src/ supabase/functions/`
--    não devolve NADA e o bucket tem 0 objetos: a feature não foi construída,
--    não existe recibo para adulterar nem tela para consertar.
--
-- 2. A sobrescrita do arquivo de outro TAMBÉM não é alcançável hoje, e por um
--    motivo que não é mérito de ninguém: sem policy de SELECT, o Postgres não
--    consegue localizar a linha para o `WHERE` do UPDATE. Reproduzido:
--    com as duas policies de escrita como estão hoje, o UPDATE de um usuário
--    sobre o arquivo de outro devolve `UPDATE 0`. Acrescentando SÓ uma policy
--    de SELECT — a correção óbvia para "ninguém consegue ler" — o mesmo UPDATE
--    passa a devolver `UPDATE 1` e o nome do arquivo do outro é trocado.
--
-- Daí a conclusão que importa: o risco presente é o INSERT, que hoje aceita
-- qualquer caminho de qualquer usuário logado (escrita arbitrária num bucket do
-- projeto). E a armadilha é que destravar a leitura sem apertar o UPDATE ABRE a
-- adulteração. As três policies têm de entrar juntas, nesta ordem de raciocínio
-- — é o que esta migration faz.
--
-- O QUE ESTA MIGRATION FAZ: alinha as três policies à convenção que o próprio
-- projeto já usa em `mockup-assets` e `mockup-art-files` (pasta por
-- `auth.uid()`, leitura também para supervisor). Nada é inventado aqui.
--
--   INSERT/UPDATE: só dentro da própria pasta ((storage.foldername(name))[1]
--                  igual ao auth.uid() do chamador);
--   UPDATE:        além da pasta, exige `owner = auth.uid()`, que o Storage
--                  grava no upload — defesa em profundidade, para um caminho
--                  montado à mão não valer;
--   SELECT:        própria pasta OU is_supervisor_or_above, senão o
--                  comprovante não serve de prova para quem precisa conferir.
--
-- SEM RISCO DE REGRESSÃO: com 0 objetos e 0 consumidores, não há upload nem
-- leitura para quebrar. `service_role` segue na lista de roles das policies
-- (como estava) e de todo jeito ignora RLS.
--
-- A partir daqui a convenção de caminho é contrato: `<auth.uid()>/<arquivo>`.
-- Quem construir a tela de recibo precisa gravar nesse formato.

DO $precondition$
BEGIN
  -- O bucket é criado por 20260512163629 (public = true) e virou privado em
  -- produção fora de migration. O dump do schema vivo NÃO carrega dados de
  -- storage.buckets, então no replay do Gate E40 (baseline + migrations
  -- aplicadas depois do dump) ele não existe e a versão anterior desta
  -- migration abortava sempre. Criar com public = false quando ausente
  -- reproduz o estado real de produção sem depender de dado fora do schema.
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'recibos-entrega') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'recibos-entrega',
      'recibos-entrega',
      false,
      10 * 1024 * 1024,
      ARRAY['image/jpeg','image/png','image/webp','application/pdf']
    );
  END IF;

  IF (SELECT public FROM storage.buckets WHERE id = 'recibos-entrega') IS NOT FALSE THEN
    RAISE EXCEPTION 'Precondição falhou: bucket recibos-entrega não está privado — reavaliar antes de mexer nas policies';
  END IF;

  -- Se alguém subiu arquivo entre a medição e o apply, o filtro de pasta pode
  -- tornar objeto existente inacessível ao dono. Melhor abortar e reavaliar que
  -- esconder dado de alguém.
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'recibos-entrega') THEN
    RAISE EXCEPTION
      'Precondição falhou: o bucket recibos-entrega tem % objeto(s), e em 2026-12-02 tinha 0. Reavaliar a convenção de caminho antes de aplicar.',
      (SELECT count(*) FROM storage.objects WHERE bucket_id = 'recibos-entrega');
  END IF;
END;
$precondition$;

DROP POLICY IF EXISTS "recibos_authenticated_write" ON storage.objects;
CREATE POLICY "recibos_authenticated_write" ON storage.objects
  FOR INSERT
  TO authenticated, service_role
  WITH CHECK (
    bucket_id = 'recibos-entrega'::text
    AND (storage.foldername(name))[1] = ((SELECT auth.uid()))::text
  );

DROP POLICY IF EXISTS "recibos_authenticated_update" ON storage.objects;
CREATE POLICY "recibos_authenticated_update" ON storage.objects
  FOR UPDATE
  TO authenticated, service_role
  USING (
    bucket_id = 'recibos-entrega'::text
    AND (storage.foldername(name))[1] = ((SELECT auth.uid()))::text
    AND owner = (SELECT auth.uid())
  )
  WITH CHECK (
    bucket_id = 'recibos-entrega'::text
    AND (storage.foldername(name))[1] = ((SELECT auth.uid()))::text
  );

DROP POLICY IF EXISTS "recibos_authenticated_read" ON storage.objects;
CREATE POLICY "recibos_authenticated_read" ON storage.objects
  FOR SELECT
  TO authenticated, service_role
  USING (
    bucket_id = 'recibos-entrega'::text
    AND (
      (storage.foldername(name))[1] = ((SELECT auth.uid()))::text
      OR is_supervisor_or_above(auth.uid())
    )
  );

DO $postcondition$
DECLARE
  v_write text;
  v_update_qual text;
  v_read text;
BEGIN
  SELECT with_check INTO v_write FROM pg_policies
   WHERE schemaname='storage' AND tablename='objects' AND policyname='recibos_authenticated_write';
  SELECT qual INTO v_update_qual FROM pg_policies
   WHERE schemaname='storage' AND tablename='objects' AND policyname='recibos_authenticated_update';
  SELECT qual INTO v_read FROM pg_policies
   WHERE schemaname='storage' AND tablename='objects' AND policyname='recibos_authenticated_read';

  IF v_write IS NULL OR v_write NOT LIKE '%foldername%' THEN
    RAISE EXCEPTION 'Pós-condição falhou: INSERT de recibos-entrega continua sem filtro de pasta';
  END IF;
  IF v_update_qual IS NULL OR v_update_qual NOT LIKE '%foldername%' OR v_update_qual NOT LIKE '%owner%' THEN
    RAISE EXCEPTION 'Pós-condição falhou: UPDATE de recibos-entrega continua sem filtro de pasta/owner';
  END IF;
  IF v_read IS NULL THEN
    RAISE EXCEPTION 'Pós-condição falhou: policy de SELECT de recibos-entrega não foi criada — o bucket segue ilegível';
  END IF;
END;
$postcondition$;
