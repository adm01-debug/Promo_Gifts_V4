-- L131 — `mockup-assets` deixa de ser público.
--
-- Antes: qualquer pessoa com a URL lia o mockup e a logo do cliente, sem login —
-- inclusive arte de cliente concorrente. O código passou a assinar URLs
-- (`src/lib/mockup-storage.ts`) e a gravar o CAMINHO no banco, então o arquivo
-- continua abrindo para o dono, para o supervisor+ (policy de SELECT existente)
-- e para links compartilhados (URL assinada de 7 dias).
--
-- Policies de `storage.objects` para este bucket JÁ existem e são suficientes:
--   SELECT  (authenticated) dono da pasta {uid}/ ou is_supervisor_or_above
--   INSERT  (authenticated) dono da pasta {uid}/
--   UPDATE  (authenticated) dono da pasta {uid}/
--   DELETE  (authenticated) dono da pasta {uid}/
-- Falta só o bucket deixar de servir leitura anônima.
--
-- Rollback:
--   UPDATE storage.buckets SET public = true WHERE id = 'mockup-assets';

UPDATE storage.buckets
   SET public = false
 WHERE id = 'mockup-assets'
   AND public IS DISTINCT FROM false;
