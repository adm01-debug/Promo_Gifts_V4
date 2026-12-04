-- Rollback: 20261202143000_fix_recibos_entrega_storage_policies.sql
--
-- Devolve as duas policies de escrita do bucket `recibos-entrega` ao texto que
-- estava em produção em 2026-12-02 e remove a policy de SELECT que a migration
-- cria.
--
-- NÃO rode sem motivo: reabre a superfície de escrita arbitrária — qualquer
-- usuário autenticado volta a poder gravar e sobrescrever qualquer caminho
-- dentro do bucket. Só faz sentido se o filtro de pasta tiver quebrado um
-- consumidor real que grave fora de `<auth.uid()>/`.
--
-- Estado de origem, lido em `pg_policies` em 2026-12-02 (reproduzido abaixo):
--   recibos_authenticated_write  INSERT  {authenticated,service_role}
--     with_check = (bucket_id = 'recibos-entrega'::text)
--   recibos_authenticated_update UPDATE  {authenticated,service_role}
--     qual = with_check = (bucket_id = 'recibos-entrega'::text)
--   Nenhuma policy de SELECT para este bucket.
--
-- Idempotente: pode rodar duas vezes.
--
-- O bucket em si NÃO é removido: a migration só o cria quando ele já não
-- existe (replay do Gate E40 sem o dado de storage.buckets), e em produção ele
-- é pré-existente. Apagar o rollback apagaria objetos de clientes.

DROP POLICY IF EXISTS "recibos_authenticated_read" ON storage.objects;

DROP POLICY IF EXISTS "recibos_authenticated_write" ON storage.objects;
CREATE POLICY "recibos_authenticated_write" ON storage.objects
  FOR INSERT
  TO authenticated, service_role
  WITH CHECK (bucket_id = 'recibos-entrega'::text);

DROP POLICY IF EXISTS "recibos_authenticated_update" ON storage.objects;
CREATE POLICY "recibos_authenticated_update" ON storage.objects
  FOR UPDATE
  TO authenticated, service_role
  USING (bucket_id = 'recibos-entrega'::text)
  WITH CHECK (bucket_id = 'recibos-entrega'::text);

DO $postcondition$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname='storage' AND tablename='objects' AND policyname='recibos_authenticated_read'
  ) THEN
    RAISE EXCEPTION 'Pós-condição do rollback falhou: a policy de SELECT não foi removida';
  END IF;
  IF (SELECT with_check FROM pg_policies
       WHERE schemaname='storage' AND tablename='objects' AND policyname='recibos_authenticated_write')
     LIKE '%foldername%' THEN
    RAISE EXCEPTION 'Pós-condição do rollback falhou: o INSERT continua com filtro de pasta';
  END IF;
END;
$postcondition$;
