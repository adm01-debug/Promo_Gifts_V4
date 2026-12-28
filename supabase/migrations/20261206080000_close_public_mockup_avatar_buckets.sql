-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Fechar buckets publicos de mockup e avatar.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Os buckets citados ('mockups','avatar') nao existem; os reais sao 'mockup-assets' e
-- 'mockup-art-files', ambos com public=false - ja fechados. 'avatars' tambem esta public=false.
-- A tabela 'mockups' mencionada no texto nao existe; a real e public.generated_mockups.
-- O objetivo de negocio (asset privado + URL assinada) esta cumprido.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20261206080000_close_public_mockup_avatar_buckets.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id IN ('mockups','mockup-avatars') AND public)
     AND NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id IN ('mockup-assets','mockup-art-files','avatars') AND public) THEN
    RAISE NOTICE 'no-op confirmado: nenhum bucket de mockup/avatar publico';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (nenhum bucket de mockup/avatar publico) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
