-- Migration: 20261226110000_foto_de_area_spot_nome_antigo_500
-- Rollback: supabase/rollbacks/20261226110000_rollback.sql
--
-- CAUSA (21/12/2026, aprovado pelo dono no chat):
--   36 fotos de area de gravacao da SPOT usam o id antigo 'spot-area-...' e ficaram de fora da 20261226080000,
--   que so tratou 'spot-pa-...'. Foram regravadas no Cloudflare Images, no MESMO id, com o arquivo oficial de
--   500 px (36 de 36, conferido por amostra na URL publica). O banco ainda diz 190 px.
--
-- O QUE MUDA
--   width_px/height_px = 500, file_size_bytes e content_hash do arquivo novo, so nas linhas que ainda dizem 190 px.
--   Valores antigos em archive.foto_area_nome_antigo_20261221. Em banco sem dados (replay do E40) nada acontece.

CREATE TEMP TABLE _tam (img text PRIMARY KEY, sz bigint NOT NULL, h text NOT NULL) ON COMMIT DROP;
INSERT INTO _tam VALUES
('spot-area-30506_102_1_12_1',165382,'63fa4ab8f5f5af335f324f0faa2a12703a674556b32cace738b2217547dde24c'),
('spot-area-30506_103_1_10_2',97881,'2f76c979eafa5e939dbb191c29e166f747f71d4b20a1ca88163ccdc759be2b67'),
('spot-area-30506_114_1_3_1',95931,'11f5d2fce29b3ac87ba0d6e2731e0884a218b1450924e6ca5780a0921f18ac05'),
('spot-area-30508_132_1_4_2',110368,'af53dd495963cd04f67ffe927eee16ac5fa1cb2efa7da41cd59954cc2112cf5d'),
('spot-area-30512_119_1_4_1',92243,'82b76b80ce604ae348fbe41f90ca2da0baae1b3c59eb2da8e03fed9f3d552874'),
('spot-area-30512_164_1_2_1',165654,'54758321c07d9e944395f88a32fef935ddd700833fe48dd5cf3cf82b5f61a2f4'),
('spot-area-30514_112_1_2_2',142592,'708bc5cf6c8e1a58f31f9f7082bdfd92fe1b16aa85b6ffd9837352ef5cd8cbcf'),
('spot-area-30514_149_1_11_1',166326,'aaf342c6d9fe6dfb4d9340adb2bb9afb76c0067474473a0daf711594c901e0a4'),
('spot-area-38250_05_1_1_1',66377,'c4f62dfada97928f2c75050738ed32f8fc7a40dddd0b09dc1665195165ef3a53'),
('spot-area-38250_05_1_2_1',66608,'8bd8c1d78fc63cde66f5331e2c37ff631824f2e3b70ddd090d1c0e5967460fed'),
('spot-area-38250_06_1_1_1',49971,'0a1daee482b780b4f2340ce456438f6f4a8369db58d1ef7295cf332e13e0cd5c'),
('spot-area-38250_06_1_2_1',50059,'884c0973fba72bf1cd609a5d5bf5d36c12c2c4d32ea4478f1664211c18650f38'),
('spot-area-38250_08_1_1_1',67488,'9637b6cef7a1502fb34bff859579368b0be9a905db63c9e3075e4ab11f36fb08'),
('spot-area-38250_08_1_2_1',67687,'40abf1ec92fa0f928a9f68a04b423d3333d787ba43b83530efd16deaa6f01ccb'),
('spot-area-38250_14_1_1_1',93703,'59166095967bec37b7ce5eeb640389f15f3a2eb15610de817bb07af56e25f170'),
('spot-area-38250_14_1_2_1',87531,'344a13e58b7aa119cee04ecca82d5284f945e82813f863871ec93a714e6ba1e1'),
('spot-area-51102_124_1_2_1',22306,'426b3270f183b963d7633dfd8e942f4a007f8ed5595fc08aac55f3e9f3b4c890'),
('spot-area-57344_109_1_1_4',120587,'c10e63b73fc512f847e968134ea2f3a7de750916b7475dd2a98c590b71edbeff'),
('spot-area-81111_109_1_1_1',21380,'579d612a0d3abd1f1785c0feb78b923355def2582cb07aeeff016acf549254fa'),
('spot-area-81119_119_1_1_1',14654,'79b41078b4dca8991e9a0a04faaddeb60255653036455f2be5bbfad3b03c81d7'),
('spot-area-92046_160_1_2_1',111541,'858a025677862f2a1e8dc140f5de59602d68d095aa6d996dddd197594466d7da'),
('spot-area-92166_55_1_1_1',117399,'28cdc9bfa5a557bab3e5293782fbce06b31ea157843c57de9423927347df7475'),
('spot-area-92323_150_1_1_2',91670,'991c34c11079c83302937614d6f3bf2f260f794a4f33423342972cce541659c8'),
('spot-area-92357_119_1_1_2',139208,'06a3d4904dbaff0f6a666cf108201b5a324ad3732c89a9f358dead47cd62d79a'),
('spot-area-92515_103_1_1_2',146486,'f0bad29bf2dc7aeb91b1bd601250c3ecb0fe69faefc2ca9d8d121bc40b53fb3d'),
('spot-area-92725_104_1_1_1',37810,'e301e4225b6361e25e55054b8ad47098f106bdc898b13a8b4af6c34387a74b57'),
('spot-area-93792_103_1_2_3',105293,'7d1a63673b66026cb6a451b046dd53d0537f52235480b3ee89c7ac974c797583'),
('spot-area-93792_160_1_2_1',174251,'7d2898082f79645bead8226c5cda5e92e1c2ea8fe6d5a9a2ee1573aeb3366d6e'),
('spot-area-93873_110_3_1_1',67139,'d2ea79350dc252daefbd8efc9f87eaddeb95a81cbfda202f783d967eeda870ff'),
('spot-area-94053_119_1_1_1',175009,'07a65f6a9244680765fd2400744bd4b228a24cedf62eced3be9db468cd2b4fe6'),
('spot-area-94620_106_1_1_1',67021,'035fca9f22fdf9ed5a66913ff9466df02ae7b059d5e7cf295e8c7b61c5597290'),
('spot-area-94697_124_1_3_1',81630,'24752f7bf0e7e68c642370e1dd0b29064229a99a8a49dbbf8e3d902439e36cbe'),
('spot-area-97357_105_1_2_1',51939,'7b77ca360aac4923c606cd53503753f6d5e6057883678acd3a56bb7effd2e1fa'),
('spot-area-99135_109_1_2_2',136158,'1afc9ce70709ad1de31725262442babcc9bcd6b2f2e20b22985a28aab6281594'),
('spot-area-99138_103_1_4_2',72682,'bfe1586aec7dd1b31b260f2309e27f3bbbce000673be0654796b6ffbbf28afd7'),
('spot-area-99140_100_1_3_2',246828,'dd8485259d0e996a2b3a904608cac8af722afaeba0d71217473ed09838f71606');

-- soft-delete-exempt: copia de seguranca de valores antigos, tabela de arquivo sem ciclo de vida proprio
CREATE TABLE IF NOT EXISTS archive.foto_area_nome_antigo_20261221 AS
SELECT i.id, i.width_px, i.height_px, i.file_size_bytes, i.content_hash, i.canonical_image_id, i.is_shared,
       now() AS guardado_em
  FROM public.product_images i
  JOIN _tam t ON t.img = i.cloudflare_image_id
 WHERE i.width_px = 190;
REVOKE ALL ON archive.foto_area_nome_antigo_20261221 FROM PUBLIC, anon, authenticated;

SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);

-- Uma linha por comando: o gatilho fn_autolink_canonical_on_content_hash reagrupa fotos iguais a cada troca de hash.
DO $do$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT i.id, t.sz, t.h
      FROM public.product_images i
      JOIN _tam t ON t.img = i.cloudflare_image_id
     WHERE i.width_px = 190
     ORDER BY i.created_at, i.id
  LOOP
    UPDATE public.product_images
       SET width_px = 500, height_px = 500, file_size_bytes = r.sz, content_hash = r.h,
           last_modified_source = 'migration', updated_at = now()
     WHERE id = r.id;
  END LOOP;
END
$do$;
