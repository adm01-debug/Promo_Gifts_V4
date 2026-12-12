-- Rollback da 20261208160000_categorias_etapa4_aplicar
-- Devolve categoria, categoria principal, travas e vinculos de categoria dos produtos movidos;
-- reativa as 2 categorias desativadas e devolve os 2 mapeamentos; desativa (nao apaga) as subcategorias
-- criadas que ficarem vazias.
UPDATE public.products p
   SET category_id = b.category_id, main_category_id = b.main_category_id, locked_fields = b.locked_fields
  FROM public._bkp_categoria_20261208 b
 WHERE p.id = b.product_id;

DELETE FROM public.product_category_assignments pca
 USING public._bkp_categoria_20261208 b
 WHERE pca.product_id = b.product_id
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(b.pca) e WHERE (e->>'category_id')::uuid = pca.category_id);

UPDATE public.product_category_assignments pca SET is_primary = false
  FROM public._bkp_categoria_20261208 b
 WHERE pca.product_id = b.product_id AND pca.is_primary;

INSERT INTO public.product_category_assignments (product_id, category_id, is_primary, display_order, created_at)
SELECT b.product_id, (e->>'category_id')::uuid, (e->>'is_primary')::boolean, 0, now()
  FROM public._bkp_categoria_20261208 b, jsonb_array_elements(b.pca) e
ON CONFLICT (product_id, category_id) DO UPDATE SET is_primary = EXCLUDED.is_primary;

UPDATE public.supplier_category_mappings scm
   SET category_id = 'f3a6e2ea-34e7-45c5-a74c-f019bbdb8b52'
  FROM public.supplier_categories sc
 WHERE scm.supplier_category_id = sc.id AND sc.supplier_code IN ('0038_080', '0038_0270');

UPDATE public.categories SET is_active = true
 WHERE id IN ('a49b9e19-9fcb-40ca-a281-5a15cba9a4b5', 'f3a6e2ea-34e7-45c5-a74c-f019bbdb8b52');

UPDATE public.categories c SET is_active = false
 WHERE c.created_at >= '2026-12-08' AND upper(c.full_path_readable) IN (
   upper('Tecnologia | Eletrônicos > Mouse'),
   upper('Papelaria | Escritório > Material Escolar'),
   upper('Papelaria | Escritório > Kit Boas-Vindas | Onboarding'),
   upper('Tecnologia | Eletrônicos > Acessórios | Celular | Selfie'),
   upper('Saúde | Beleza | Bem Estar > Frascos | Borrifadores'),
   upper('Tecnologia | Eletrônicos > Bolsas | Estojos | Eletrônicos'),
   upper('Papelaria | Escritório > Pastas | Notebook | Tablet'),
   upper('Papelaria | Escritório > Pastas | Documentos'),
   upper('Jogos e Brinquedos > Antiestresse | Squishy'),
   upper('Embalagens > Caixas | Presente'),
   upper('Utensílios | Decoração > Adesivos | Papel de Parede'),
   upper('Tecnologia | Eletrônicos > Carregador | Indução (Wireless)'),
   upper('Embalagens > Frascos | Vidro'),
   upper('Tecnologia | Eletrônicos > Suporte | Notebook'),
   upper('Embalagens > Saquinhos | Veludo | Tecido'),
   upper('Jogos e Brinquedos > Pelúcias | Bonecos'),
   upper('Tecnologia | Eletrônicos > Ventiladores | Climatizadores'),
   upper('Embalagens > Sacolas | Papel'),
   upper('Utensílios | Decoração > Organizadores | Porta Objetos'),
   upper('Utensílios | Decoração > Porta Joias'),
   upper('Ferramentas | Utilidades > Utilidades | Domésticas'),
   upper('Jogos e Brinquedos > Educativos | Colorir'),
   upper('Papelaria | Escritório > Pastas | Convenção'),
   upper('Tecnologia | Eletrônicos > Cabos | USB'),
   upper('Jogos e Brinquedos > Carrinhos | Miniaturas'),
   upper('Jogos e Brinquedos > Brinquedos | Recreação'),
   upper('Ecologia > Kit Jardinagem'),
   upper('Jogos e Brinquedos > Brinquedos | Eletrônicos | Controle Remoto'),
   upper('Tecnologia | Eletrônicos > Suporte | Celular'),
   upper('Jogos e Brinquedos > Jogos | Tabuleiro | Cartas'),
   upper('Utensílios | Decoração > Ampulhetas'),
   upper('Tecnologia | Eletrônicos > Adaptadores | Carregadores | Hubs'),
   upper('Bar | Cozinha > Jogo Americano | Descanso de Panela'),
   upper('Saúde | Beleza | Bem Estar > Aparadores | Barbear'),
   upper('Utensílios | Decoração > Enfeites | Objetos Decorativos'),
   upper('Bar | Cozinha > Coqueteleira | Bar > Coqueteleira | Avulsa'),
   upper('Bar | Cozinha > Artigos | Churrasco > Aventais'),
   upper('Esportes | Aventura | Lazer | Viagem > Lazer > Praia | Camping'),
   upper('Esportes | Aventura | Lazer | Viagem > Viagem > Bolsas | Ombro | Transversal'),
   upper('Bar | Cozinha > Porta Copo > Porta Copo | Bambu'),
   upper('Roupas | Calçados | Acessórios > Acessórios > Carteira | Porta Cartão | Metal'),
   upper('Esportes | Aventura | Lazer | Viagem > Viagem > Acessórios | Viagem'),
   upper('Bar | Cozinha > Copos > Copos | Plástico > Copos | Plástico | Outros'),
   upper('Bar | Cozinha > Copos > Copos | Plástico > Copos | Plástico | Retrátil'),
   upper('Bar | Cozinha > Copos > Copos | Plástico > Copos | Plástico | Eco Fibra'),
   upper('Bar | Cozinha > Artigos | Churrasco > Kit Churrasco > Kit Churrasco | Embalagem a Confirmar'),
   upper('Bar | Cozinha > Artigos | Churrasco > Acessórios | Churrasco > Churrasqueira | Portátil'),
   upper('Papelaria | Escritório > Canetas > Canetas | Metal > Canetas | Metal | Tinteiro'),
   upper('Esportes | Aventura | Lazer | Viagem > Lazer > Sacola | Ecobag > Sacola | Ecobag | Plástico (PVC | PP)'),
   upper('Bar | Cozinha > Copos > Copos | Vidro > Copos | Vidro | Borossilicato'),
   upper('Roupas | Calçados | Acessórios > Acessórios > Bonés > Chapéu | Panamá'),
   upper('Papelaria | Escritório > Canetas > Canetas | Metal > Canetas | Metal | Esferográfica'),
   upper('Esportes | Aventura | Lazer | Viagem > Esportes > Academia | Fitness > Acessórios | Treino'))
   AND NOT EXISTS (SELECT 1 FROM public.products p WHERE p.category_id = c.id OR p.main_category_id = c.id);
