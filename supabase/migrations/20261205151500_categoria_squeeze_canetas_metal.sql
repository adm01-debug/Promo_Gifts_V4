-- Migration: 20261205151500_categoria_squeeze_canetas_metal
-- Rollback: supabase/rollbacks/20261205151500_rollback.sql
--
-- Muda de categoria os produtos que nao pertencem a Squeeze | Garrafas (267) e a
-- Canetas | Metal (39). Listas aprovadas pelo dono em 04/12/2026 (escolha 1A,
-- "nada e apagado"): _docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/
-- 03-SQUEEZE-MUDANCA-DE-CATEGORIA.md e 05-CANETAS-METAL-MUDANCA-DE-CATEGORIA.md.
--
-- - products.category_id e main_category_id (hoje sempre iguais nos ativos).
-- - product_category_assignments: a categoria nova vira a principal; as antigas
--   ficam, como secundarias (nada e apagado).
-- - O gatilho fn_products_capture_manual_edits trava category_id, para a
--   importacao do fornecedor nao desfazer a mudanca.
-- - Copia do estado anterior em public._bkp_categoria_20261205 (rollback).
-- - Lista 03: o destino "CANECAS | CERAMICA" e a categoria real
--   "CANECAS | PORCELANA | CERAMICA" (7 produtos).

CREATE TEMP TABLE _mudanca(lote text, fornecedor text, sku text, destino text) ON COMMIT DROP;
INSERT INTO _mudanca VALUES
    ('squeeze', 'Só Marcas', 'IG-00311', 'BAR | COZINHA > ARTIGOS | CAFÉ > ACESSÓRIOS | CAFÉ'),
    ('squeeze', 'Só Marcas', 'IG-00320', 'BAR | COZINHA > ARTIGOS | CAFÉ > ACESSÓRIOS | CAFÉ'),
    ('squeeze', 'Só Marcas', 'IG-00401', 'BAR | COZINHA > ARTIGOS | CAFÉ > ACESSÓRIOS | CAFÉ'),
    ('squeeze', 'Só Marcas', 'IG-00428', 'BAR | COZINHA > ARTIGOS | CAFÉ > ACESSÓRIOS | CAFÉ'),
    ('squeeze', 'Só Marcas', 'IG-00431', 'BAR | COZINHA > ARTIGOS | CAFÉ > ACESSÓRIOS | CAFÉ'),
    ('squeeze', 'Só Marcas', 'IG-00461', 'BAR | COZINHA > ARTIGOS | CAFÉ > ACESSÓRIOS | CAFÉ'),
    ('squeeze', 'Só Marcas', 'CO-03054', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ'),
    ('squeeze', 'Só Marcas', 'CO-21230', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ'),
    ('squeeze', 'Só Marcas', 'CO-21270', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ'),
    ('squeeze', 'Só Marcas', 'CO-21350', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ'),
    ('squeeze', 'Só Marcas', 'KT-90153', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ'),
    ('squeeze', 'Só Marcas', 'KT-90160', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ'),
    ('squeeze', 'Só Marcas', 'CO-03082', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'CO-03202', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'IX-01611', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'IX-41211', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'IX-41601', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90231', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90261', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90264', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90275', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90291', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90360', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90361', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90362', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90391', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9039D', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9040U', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9046A', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9059Q', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'VI-00812', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'VI-00822', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'IX-02411', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90118', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90186', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90269', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90270', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90278', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90286', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90324', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90392', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90398', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90421', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9042F', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90439', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90441', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9044L', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9047Z', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90542', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90567', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90567-BCO', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 03 PEÇAS'),
    ('squeeze', 'Só Marcas', 'CO-03084', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'CO-03092', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90271', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90279', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90314', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9039F', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90419', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90420', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90437', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90440', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-9046L', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90487', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90614', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90141', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90257', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90257-BCO', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90296', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90296-BCO', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90438', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90443', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90444', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90456', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'CO-03086', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'CO-03094', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90059', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90075', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90094', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90095', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90103', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90113', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90176', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90177', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90178', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90280', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90442', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90445', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90488', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ > KIT CAFÉ | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'VI-00352', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KE-00543', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'VI-00354', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90125', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90175', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90175-BCO', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90433', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 05 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KC-00443', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KC-00463', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KE-00463', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA > KIT CAIPIRINHA | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90079', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90156', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-9019Y', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90424', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90436', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90466', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90484', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90511', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90617', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('squeeze', 'Só Marcas', 'KT-90002', 'BAR | COZINHA > ARTIGOS | PIZZA > KIT PIZZA > KIT PIZZA | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90002-BCO', 'BAR | COZINHA > ARTIGOS | PIZZA > KIT PIZZA > KIT PIZZA | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90010', 'BAR | COZINHA > ARTIGOS | QUEIJO > KIT QUEIJO > KIT QUEIJO | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90012', 'BAR | COZINHA > ARTIGOS | QUEIJO > KIT QUEIJO > KIT QUEIJO | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90201', 'BAR | COZINHA > ARTIGOS | QUEIJO > KIT QUEIJO > KIT QUEIJO | 06+ PEÇAS'),
    ('squeeze', 'Só Marcas', 'VI-18612', 'BAR | COZINHA > ARTIGOS | VINHO > KIT VINHO > KIT VINHO | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'VI-18612-BCO', 'BAR | COZINHA > ARTIGOS | VINHO > KIT VINHO > KIT VINHO | 02 PEÇAS'),
    ('squeeze', 'Só Marcas', 'KT-90015', 'BAR | COZINHA > ARTIGOS | VINHO > KIT VINHO > KIT VINHO | 04 PEÇAS'),
    ('squeeze', 'Só Marcas', 'IC-01350', 'BAR | COZINHA > CANECAS'),
    ('squeeze', 'Só Marcas', 'IC-A1350', 'BAR | COZINHA > CANECAS'),
    ('squeeze', 'Só Marcas', 'CO-01230', 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'),
    ('squeeze', 'Só Marcas', 'CO-01270', 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'),
    ('squeeze', 'Só Marcas', 'CO-01350', 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'),
    ('squeeze', 'Só Marcas', 'CO-41230', 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'),
    ('squeeze', 'Só Marcas', 'CO-41270', 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'),
    ('squeeze', 'Só Marcas', 'CO-41350', 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'),
    ('squeeze', 'Só Marcas', 'CO-42271-900', 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'),
    ('squeeze', 'XBZ Brindes', '18910', 'BAR | COZINHA > CANECAS > CANECAS | INOX | METAL'),
    ('squeeze', 'Só Marcas', 'IC-00330', 'BAR | COZINHA > CANECAS > CANECAS | INOX | METAL'),
    ('squeeze', 'Só Marcas', 'IC-00500', 'BAR | COZINHA > CANECAS > CANECAS | INOX | METAL'),
    ('squeeze', 'Só Marcas', 'VI-00361', 'BAR | COZINHA > CANECAS > CANECAS | PLÁSTICO'),
    ('squeeze', 'Só Marcas', 'VI-00361-900', 'BAR | COZINHA > CANECAS > CANECAS | PLÁSTICO'),
    ('squeeze', 'Só Marcas', 'CO-42271', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO'),
    ('squeeze', 'Só Marcas', 'CO-42300', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO'),
    ('squeeze', 'Só Marcas', 'CO-42311', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO'),
    ('squeeze', 'Só Marcas', 'CO-42311-900', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00340', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00381-900', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-18341', 'BAR | COZINHA > CANECAS > CANECAS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-40501', 'BAR | COZINHA > CANTIL | PORTA WHISKY'),
    ('squeeze', 'Só Marcas', 'IC-01450', 'BAR | COZINHA > COPOS'),
    ('squeeze', 'Só Marcas', 'IC-03511', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | ALUMÍNIO'),
    ('squeeze', 'XBZ Brindes', '15159', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-00161', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-00350', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-03340', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-03400', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-03401', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-03403', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-03405', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'IC-03406', 'BAR | COZINHA > COPOS > COPOS | METAL > COPOS | INOX'),
    ('squeeze', 'Só Marcas', 'KT-90016', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'KT-90429', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00042', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00044', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00046', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00191-900', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00192', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00194', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-00196', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-01100', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-01102', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-01250', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-01252', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-01352', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-01500', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-01500-472', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-40221', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-40301', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-40351', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-40511', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-88041-900', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Só Marcas', 'VI-88511-900', 'BAR | COZINHA > COPOS > COPOS | VIDRO'),
    ('squeeze', 'Asia Import', 'GA5000P', 'BAR | COZINHA > COQUETELEIRA | BAR'),
    ('squeeze', 'Asia Import', 'GA5000PP', 'BAR | COZINHA > COQUETELEIRA | BAR'),
    ('squeeze', 'Asia Import', 'GA5010', 'BAR | COZINHA > COQUETELEIRA | BAR'),
    ('squeeze', 'Asia Import', 'GA5010PP', 'BAR | COZINHA > COQUETELEIRA | BAR'),
    ('squeeze', 'Só Marcas', 'KE-00643', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90013', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90024', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90040', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90154', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90225', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-9032Y', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90434', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90435', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90509', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90510', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90514', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90616', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00222', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00224', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00226', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00302', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00304', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00312', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00314', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00322', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00362', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00504', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-00514', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18322', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18342', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18342-BCO', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18362', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18512', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18522', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18522-BCO', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'VI-18622', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('squeeze', 'Só Marcas', 'KT-90485', 'BAR | COZINHA > MARMITAS | LANCHEIRAS'),
    ('squeeze', 'XBZ Brindes', '05022', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '05023', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '05024M', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '05024P', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '05026', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '06386', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '15438', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '18736', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '18864', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '18865', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'Só Marcas', 'CO-03081-900', 'BAR | COZINHA > XÍCARAS > XÍCARAS | VIDRO'),
    ('squeeze', 'XBZ Brindes', '05691', 'CHAVEIROS > CHAVEIROS | METAL'),
    ('squeeze', 'Só Marcas', 'KT-90045', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90119', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9013B', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9019F', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9034B', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90351', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90352', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90353', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90357', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90365', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90366', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90381-BCO', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9040E', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9042M', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90446', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90448', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90449', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9045P', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9047R', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9049T', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90506', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90519', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90520', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90521', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90522', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90524', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90525', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90527', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90528', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90529', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90530', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90541', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90545', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90549', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90560', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-90585', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9072T', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'Só Marcas', 'KT-9073Q', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('squeeze', 'XBZ Brindes', 'P@05027P', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '13324', 'BAR | COZINHA'),
    ('squeeze', 'XBZ Brindes', '01304', 'BAR | COZINHA'),
    ('squeeze', 'XBZ Brindes', 'P@05027M', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '01303', 'BAR | COZINHA'),
    ('squeeze', 'XBZ Brindes', 'P@05027G', 'BAR | COZINHA > PORTA GARRAFA'),
    ('squeeze', 'XBZ Brindes', '19049', 'BAR | COZINHA'),
    ('squeeze', 'XBZ Brindes', '13324B', 'BAR | COZINHA'),
    ('squeeze', 'XBZ Brindes', '18713', 'BAR | COZINHA'),
    ('squeeze', 'XBZ Brindes', '06385', 'BAR | COZINHA'),
    ('canetas_metal', 'XBZ Brindes', '09339', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | ECOLÓGICAS > CANETAS | BAMBU'),
    ('canetas_metal', 'Asia Import', 'CM0119P', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | ECOLÓGICAS > CANETAS | BAMBU'),
    ('canetas_metal', 'XBZ Brindes', 'ER193B', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | SEMI METAL'),
    ('canetas_metal', 'XBZ Brindes', 'ER192B', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | SEMI METAL'),
    ('canetas_metal', 'XBZ Brindes', '14795', 'PAPELARIA | ESCRITÓRIO > CANETAS > CANETAS | SEMI METAL'),
    ('canetas_metal', 'XBZ Brindes', '06078', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', 'P@14536', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '08094', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '07005', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15458', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', 'P@15153', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', 'P@177PAR', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '09433', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Spot | Stricker', '91834', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15363', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '201PAR', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '19317', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Spot | Stricker', '93499', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Spot | Stricker', '93315', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CAD450P', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CAD450', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CAD155P', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CAD155', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CAD455PP', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CAD445P', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CAD445', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15621', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15624', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15620', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15623', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CJ300PP', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CJ300P', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '14005', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CJ150P', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'Asia Import', 'CJ150', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', 'P@12609', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15626', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '19314', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO'),
    ('canetas_metal', 'XBZ Brindes', '15585', 'PAPELARIA | ESCRITÓRIO > KIT EXECUTIVO');

UPDATE _mudanca SET destino = 'BAR | COZINHA > CANECAS > CANECAS | PORCELANA | CERÂMICA'
 WHERE destino = 'BAR | COZINHA > CANECAS > CANECAS | CERÂMICA';

CREATE TEMP TABLE _alvo ON COMMIT DROP AS
SELECT DISTINCT ON (p.id) p.id AS product_id, c.id AS nova_categoria, m.lote
  FROM _mudanca m
  JOIN public.suppliers s ON s.name = m.fornecedor
  JOIN public.products p ON p.supplier_id = s.id AND p.sku = m.sku AND p.deleted_at IS NULL
  JOIN public.categories c ON upper(c.full_path_readable) = upper(m.destino);

DO $$
DECLARE v integer;
BEGIN
  SELECT count(*) INTO v FROM _alvo;
  IF v <> 306 THEN
    RAISE EXCEPTION 'Esperava 306 produtos com categoria de destino encontrada, achou %', v;
  END IF;
END $$;

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_categoria_20261205 AS
SELECT p.id AS product_id, p.category_id, p.main_category_id, p.category_name, p.locked_fields,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('category_id', pca.category_id, 'is_primary', pca.is_primary))
                   FROM public.product_category_assignments pca WHERE pca.product_id = p.id), '[]'::jsonb) AS pca,
       a.lote, now() AS saved_at
  FROM public.products p JOIN _alvo a ON a.product_id = p.id;

ALTER TABLE public._bkp_categoria_20261205 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_categoria_20261205 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_categoria_20261205 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_categoria_20261205 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_categoria_20261205 TO service_role;
  END IF;
END $$;
COMMENT ON TABLE public._bkp_categoria_20261205 IS
  'Copia da categoria dos produtos antes da 20261205151500 (rollback). Sem acesso pelo app.';

UPDATE public.products p
   SET category_id = a.nova_categoria, main_category_id = a.nova_categoria
  FROM _alvo a
 WHERE p.id = a.product_id
   AND (p.category_id IS DISTINCT FROM a.nova_categoria OR p.main_category_id IS DISTINCT FROM a.nova_categoria);

UPDATE public.product_category_assignments pca
   SET is_primary = false
  FROM _alvo a
 WHERE pca.product_id = a.product_id AND pca.is_primary AND pca.category_id <> a.nova_categoria;

INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
SELECT a.product_id, a.nova_categoria, true, 0, now() FROM _alvo a
ON CONFLICT (product_id, category_id) DO UPDATE SET is_primary = true;

DO $$
DECLARE v_err integer;
BEGIN
  SELECT count(*) INTO v_err FROM _alvo a JOIN public.products p ON p.id = a.product_id
   WHERE p.category_id IS DISTINCT FROM a.nova_categoria
      OR NOT EXISTS (SELECT 1 FROM public.product_category_assignments x
                      WHERE x.product_id = a.product_id AND x.category_id = a.nova_categoria AND x.is_primary);
  IF v_err > 0 THEN
    RAISE EXCEPTION '% produtos nao ficaram na categoria nova', v_err;
  END IF;
  RAISE NOTICE 'Categoria alterada em 306 produtos';
END $$;
