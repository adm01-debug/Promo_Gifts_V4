-- Migration: 20261208180000_asia_pede_desativacao_copias_pp
-- Rollback: supabase/rollbacks/20261208180000_rollback.sql
--
-- A carga diaria da Asia (API oficial) grava o produto-pai (SKU terminado em P, ex. CH7005P) como se
-- fosse variacao; fn_derive_parent_ref acrescenta outro P e a esteira cria um segundo produto
-- "CH7005PP" com uma variante falsa sem cor, ao lado do produto real "CH7005P".
-- Analise de 08/12/2026 (cada um conferido): 175 dos 202 produtos "PP" sao copias; 27 sao o unico
-- cadastro do produto e ficam. Decisao do dono em 08/12/2026.
--
-- Esta migration:
-- - leva para o produto real, so quando ele esta vazio: descricao (9) e embalagem do fornecedor (13);
-- - cria o pedido de desativacao (pendente) das copias, para aprovacao humana em /admin/descontinuados;
--   nada e desativado nem apagado aqui (apagar quebraria 723 tecnicas de gravacao).
-- - Fica de fora: KC0124PP (esta num orcamento pendente; editar orcamento exige produto ativo),
--   MC700PP e BAC005PP (o produto real foi desativado pela auditoria automatica de jun/2026; a copia e o
--   unico anuncio do produto no site, e produto sem estoque continua no site - regra do dono).
-- Estoque nao e criterio: so sai a copia que tem o produto real ativo ao lado.
-- - Materiais que so a copia tem (116) NAO sao levados: parte e excesso da extracao; revisao a parte.
-- A correcao da carga (abrir as variacoes do pai) vem em PR propria.

CREATE TEMP TABLE _pp (copia_id uuid PRIMARY KEY, copia_sku text, real_id uuid, real_sku text) ON COMMIT DROP;
INSERT INTO _pp VALUES
  ('f7988616-dddf-4245-bee3-9b53823fd566'::uuid, 'BAC003PP', '79b46ff1-c71e-42af-86ab-a871346d4f47'::uuid, 'BAC003P'),
  ('809b99aa-9906-407e-ab3f-224086019510'::uuid, 'BAC004PP', 'd71013f4-2866-49c5-9c8d-bb96e169f185'::uuid, 'BAC004P'),
  ('36b94d58-4a3e-4d42-8ced-83d2d900feae'::uuid, 'BAC007PP', '49396808-0269-4e34-8a0b-866f1fb0b666'::uuid, 'BAC007P'),
  ('616bad12-471a-4888-a33d-7d73ada55f7e'::uuid, 'BAC009PP', 'a364f7f7-a5d2-47f5-837a-66b411774e3a'::uuid, 'BAC009P'),
  ('946d59b7-3714-4630-9190-a723fea84442'::uuid, 'BAC010PP', 'e91c612e-0302-41b7-8564-c606a492bdac'::uuid, 'BAC010P'),
  ('4a1ad94f-87a8-4043-9a2a-a09e741ab2bc'::uuid, 'BAC011PP', '1ebb5f0c-329d-4533-a96e-6d0a5003720f'::uuid, 'BAC011P'),
  ('58073c32-7ac0-4bbf-bc04-36f45e4bd0d3'::uuid, 'BAC012PP', '27c9432e-6bb8-494f-b25e-6aa334e779b1'::uuid, 'BAC012P'),
  ('adae0e97-b60d-4953-abdf-6607c8c3c74f'::uuid, 'BAC014PP', '2b405f07-a522-4465-b817-268fc5825294'::uuid, 'BAC014P'),
  ('92b45218-21df-4ba0-b4ea-340976f1e47a'::uuid, 'BAC015PP', 'd482ad01-ef17-43e3-8506-f9c323f6b808'::uuid, 'BAC015P'),
  ('27ff2625-5512-48ff-98e6-211c8a1f8d10'::uuid, 'BCO1000PP', '88e6eaca-ca0f-417b-a9a3-7ebde9c70f2e'::uuid, 'BCO1000P'),
  ('be4503c9-234a-4aac-86fd-a5fe79dfa389'::uuid, 'BJT001PP', '5a849961-54f6-4c32-b820-6022d02ccd62'::uuid, 'BJT001P'),
  ('8f929ccc-e589-4d43-886d-bac6dd1ce0ac'::uuid, 'BJT002PP', '4439ad80-5f4a-4f04-ba90-091a25ec4c1a'::uuid, 'BJT002P'),
  ('289f80e3-6a8c-4e6a-b90d-c85f7fe72244'::uuid, 'BJT003PP', '496ed633-0660-4a76-a749-6b4bce53f3a1'::uuid, 'BJT003P'),
  ('bf834543-4306-449b-b4e9-e9956b301b67'::uuid, 'BL028PP', 'fe34ee29-64ed-4c63-b00f-863ba6d28d3b'::uuid, 'BL028P'),
  ('35d35297-94b5-4e67-98da-c8fe135f363f'::uuid, 'BL029PP', 'cdb1422e-f7f1-4606-a990-db837d4ecc06'::uuid, 'BL029P'),
  ('32816bab-abde-4edf-b430-506b73895051'::uuid, 'BL030PP', '3f7a16a2-8185-45d9-bb01-863475efb9cc'::uuid, 'BL030P'),
  ('da455980-e6ba-41ce-ac3a-e00959ef3995'::uuid, 'BL033PP', 'f16a49a3-6706-4976-9082-e815769f98e5'::uuid, 'BL033P'),
  ('62380fc8-28fd-4471-a6d3-13acedb0b735'::uuid, 'BL034PP', '75f3e07c-0e31-48d7-9966-8d01e5d28c78'::uuid, 'BL034P'),
  ('39f6177e-e67c-4752-abb9-89a62ec32e48'::uuid, 'BL048PP', 'ec5ab5d4-e9f1-4994-aa3a-f42d22a8c436'::uuid, 'BL048'),
  ('8a2028d7-dd84-4ca6-957d-be755fa90d2f'::uuid, 'BP0004PP', '82098404-742c-47b6-9841-127be68ffb81'::uuid, 'BP0004P'),
  ('b315493b-ff7d-4bf2-aa53-7ea4b7c73936'::uuid, 'BP0007PP', 'd7dd39df-56d0-4744-a57a-da68a747d9d8'::uuid, 'BP0007P'),
  ('e544cc1d-a819-407a-975d-f1472b6996d3'::uuid, 'BP0008PP', 'edd9d8d9-950c-4d74-8c90-023ba250ee06'::uuid, 'BP0008P'),
  ('4ada5c48-9a37-4051-a80b-2b4654113e78'::uuid, 'BP0010PP', 'dbc8e5a9-b20d-4053-8cbf-145cf22cbe82'::uuid, 'BP0010P'),
  ('1aea7784-62c0-4d9f-8610-ffdcbc193966'::uuid, 'BT200PP', '035e4a8a-e45b-4f32-b632-af5894a1806f'::uuid, 'BT200P'),
  ('bb394358-7ad9-4b6f-9059-823c925fd593'::uuid, 'BT201PP', 'af495686-b8ea-490d-a0d2-2c690818af74'::uuid, 'BT201P'),
  ('2d26c270-2d28-4889-a19e-7b68d5c07bc1'::uuid, 'BT202PP', '562a056b-6e52-41df-b4ea-4fae17c2cad6'::uuid, 'BT202P'),
  ('78aa2586-bda0-4112-9a31-45920e8f784f'::uuid, 'BT210PP', 'a8d276b6-727b-4917-923b-0dc34b864306'::uuid, 'BT210P'),
  ('fc5fd628-27cc-4f57-9a11-072635e6d9ab'::uuid, 'BT211PP', '67aa0212-f5d5-4281-9def-e2c0d74e920a'::uuid, 'BT211P'),
  ('ae6fa52c-7dc0-47ac-a679-d1f89c42e056'::uuid, 'BT212PP', '06003e76-2e45-4c5f-bdd6-a572518b49a7'::uuid, 'BT212P'),
  ('ef5a2d39-d5f8-4a04-978f-c42344a9717f'::uuid, 'BT213PP', '1fd1baeb-7088-4396-94bb-a102aec9fe0a'::uuid, 'BT213P'),
  ('7a562438-a732-47a6-8ca0-fb756c272b77'::uuid, 'BT301PP', '2605e942-9cec-42e3-b67d-ce5058eae399'::uuid, 'BT301P'),
  ('4d30f616-a48b-460e-a76e-bc4380da0edf'::uuid, 'BT302PP', 'd66dded1-3829-410b-8563-4e9beeb75d4a'::uuid, 'BT302P'),
  ('db9f54bf-1cd0-4de0-895b-75ab5cfe2630'::uuid, 'BT303PP', 'ffd812b3-4514-4bf4-9a90-4c589373c39d'::uuid, 'BT303P'),
  ('ec324d08-161e-4e37-abf6-2d3f5768afaf'::uuid, 'BT304PP', '629dea30-1620-4727-9948-0da5b6ca1813'::uuid, 'BT304P'),
  ('c835f031-889d-4cfa-a5f2-becedd166b23'::uuid, 'BT305PP', 'e64cd887-ce29-4ce7-9606-583510639a48'::uuid, 'BT305P'),
  ('179398a5-2b8a-4be2-a0b5-66350be47584'::uuid, 'BT307PP', 'f3509431-5bc6-4765-9413-9c0a3b076bc5'::uuid, 'BT307P'),
  ('a0a8ea4b-6ff5-41ce-91f3-c179f494a9d0'::uuid, 'BT309PP', 'bd5cbdb0-6106-4271-aa9d-dfda17b47cf9'::uuid, 'BT309P'),
  ('49996a47-2e83-46f2-8f40-7674d4bad2ef'::uuid, 'BT310PP', '96232576-189d-415a-b378-5ee585e34890'::uuid, 'BT310P'),
  ('50abbd3b-e2dd-4757-8a73-5e83c219aad2'::uuid, 'BT311PP', '17d45004-73f8-4393-989b-4934fab21415'::uuid, 'BT311P'),
  ('76fc41e0-6d3a-4122-a46b-2101bcfff174'::uuid, 'BT313PP', 'f993b4ed-ae22-450e-8736-406af6c5fa68'::uuid, 'BT313P'),
  ('fe94edef-7828-4b51-a39e-e62273334ac6'::uuid, 'CA8400PP', '10dcfca3-b7ef-4f3c-b436-d51b81ba2996'::uuid, 'CA8400P'),
  ('f2551f79-0abb-4945-82a0-5e156724d908'::uuid, 'CA9000PP', '0f5e5dfc-3131-430b-8383-14dc2341e2a6'::uuid, 'CA9000P'),
  ('6b4f98db-5eb7-4a2b-acfc-292768010cb8'::uuid, 'CA9100PP', '964f3c20-66ad-476f-b929-77adb897e6b6'::uuid, 'CA9100P'),
  ('0797afc3-f72e-4545-bb06-0d3a8033d85f'::uuid, 'CAD010PP', 'bb3a4226-ae5b-4768-978f-099b2d5c969f'::uuid, 'CAD010'),
  ('d1673337-3fe8-482c-88e1-048549e0aaa1'::uuid, 'CAD011PP', '37b56039-a94b-4cd0-a2b0-31ff659182a1'::uuid, 'CAD011P'),
  ('c18bc388-444e-4181-8646-f782852c86e2'::uuid, 'CAD200PP', 'c093d6fe-b4bf-4f94-88d5-3df2f67b6007'::uuid, 'CAD200P'),
  ('37fa5d8b-f17b-4737-a52c-8c3778d5ebb5'::uuid, 'CAD300PP', 'c6cf3213-7e8f-4f41-86e3-31521f796725'::uuid, 'CAD300P'),
  ('e0bab655-802a-4e56-8fcb-079ddc1761e0'::uuid, 'CAD350PP', '27ecfebd-5b6a-42b6-be0d-29bae90ce570'::uuid, 'CAD350P'),
  ('7326da59-2c8a-4b91-b0dc-5ab7fdf0e27e'::uuid, 'CAD360PP', '34e693c0-5956-4b7a-9994-bf5c4d0a014e'::uuid, 'CAD360P'),
  ('a4d33123-be8a-478c-9fa1-5b8fb1508e03'::uuid, 'CAD370PP', '5e649334-31b6-43ba-ab15-55b5a36677b7'::uuid, 'CAD370P'),
  ('a2ec9cc2-be46-4550-97c0-35a70f6cb65e'::uuid, 'CAD380PP', 'd5a2f102-2ed8-48c5-8cc9-c5ee2553b883'::uuid, 'CAD380P'),
  ('581875a0-aee1-41dc-ad9e-137da72b21f7'::uuid, 'CAD390PP', '6af885d3-6f20-4522-b7af-080c1370264e'::uuid, 'CAD390P'),
  ('1f7cab04-6dda-4b29-8618-b1203b45bd1f'::uuid, 'CAD420PP', '1357dd9f-4885-43b9-84b2-af4d24e0c1fc'::uuid, 'CAD420P'),
  ('5d593ec4-4637-4aeb-9f09-10371b115194'::uuid, 'CAD460PP', '59f0913f-3f94-499c-8d87-196409d0e5f4'::uuid, 'CAD460'),
  ('491c1edc-dd4d-4309-813a-ea1728a4e0af'::uuid, 'CB12948PP', 'a8b10242-dac2-412f-a33d-45c5952bd188'::uuid, 'CB12948P'),
  ('5bdeadd3-b2bd-406b-878c-9a01569327a6'::uuid, 'CB13516PP', '36cae991-18a6-4111-a5d6-57d023a3b15b'::uuid, 'CB13516P'),
  ('6595d8f3-c433-4036-b5f2-6756c8291906'::uuid, 'CB22491PP', 'efe837e3-8618-4de4-8062-1f91f53dd53f'::uuid, 'CB22491P'),
  ('f8c2d54c-84c7-42b2-b9a4-240acbf301a0'::uuid, 'CB2270PP', 'c3f60f12-f2fa-44a3-a2f9-319f01d988d6'::uuid, 'CB2270P'),
  ('a79587b8-2443-4099-aa4f-90e764b7c2ac'::uuid, 'CB2275PP', 'c2711a69-62a4-405d-8eaf-078bacaa6406'::uuid, 'CB2275P'),
  ('c1e0bce0-c6ba-4bb6-990d-2effea334563'::uuid, 'CH0211PP', '24dbac6e-c4c1-4e10-bc67-f465874896d0'::uuid, 'CH0211'),
  ('b339e6ef-16f7-4b4d-b18f-7e845045685b'::uuid, 'CH0510PP', '916a7ed3-797d-41eb-a1c6-8789f260b035'::uuid, 'CH0510P'),
  ('2edc150a-6414-4ae4-8b26-b4f90198b9ed'::uuid, 'CH0685PP', '4d5937b6-914e-4107-a31f-f4f5a3aa2840'::uuid, 'CH0685P'),
  ('c00c8edd-2368-416d-8e17-0ee90266ba49'::uuid, 'CH6898PP', '3cb3f18e-14a5-49fb-be2c-e19e33b9ea2b'::uuid, 'CH6898P'),
  ('aca9eec7-7f65-4bfe-989f-55d9cfa4333e'::uuid, 'CH7000PP', '88b4e310-0886-42fb-a1d9-00cb286351f9'::uuid, 'CH7000P'),
  ('590c5daa-7a27-4deb-b32d-2bc920b69d7d'::uuid, 'CH7005PP', '737548e7-5b2e-49bb-9d40-8906e4145178'::uuid, 'CH7005P'),
  ('5b1f0a10-322f-43a7-91b6-99b24bb22582'::uuid, 'CH7010PP', '0e0acc1a-f2df-42db-ab2d-4dd0f7e5480b'::uuid, 'CH7010'),
  ('14488561-b022-45ea-bfa9-df54d560b950'::uuid, 'CH7015PP', '038cb30d-7df8-49e5-b414-a8ff8a883d1c'::uuid, 'CH7015P'),
  ('34602a92-d043-4466-af9d-fda49103c24b'::uuid, 'CH7020PP', '300812aa-e286-45c9-a557-b9a451bbd611'::uuid, 'CH7020P'),
  ('7cc20b60-042c-4749-a7e8-e251ec9cae83'::uuid, 'CH7025PP', '7a61e060-cf06-4c89-80e7-ae4d799a6a16'::uuid, 'CH7025P'),
  ('d7bac831-3b69-40c9-bd0f-6b7bde4fc9ff'::uuid, 'CH7030PP', '4ff768a8-5ba8-49d9-94fb-606430eab56b'::uuid, 'CH7030'),
  ('f16cc62f-0b29-4fa9-86a9-3faa3839f417'::uuid, 'CH7035PP', '307f692a-a2fd-448e-8427-8be2657a03f6'::uuid, 'CH7035P'),
  ('83b5ee40-3207-4147-b158-1f7a22e244c5'::uuid, 'CH7040PP', '12eab5a6-96ac-442f-8c54-9aa732345b00'::uuid, 'CH7040P'),
  ('758e0c70-93d3-4db1-b7d7-3a10678e7225'::uuid, 'CH7045PP', 'f47c7685-5cfc-495e-b401-9a6b44fe5b3e'::uuid, 'CH7045P'),
  ('fc09462e-67f4-48c8-8f9e-d16561ba017f'::uuid, 'CH7050PP', '6ab6356a-0a86-4b47-91c8-672ec3e8069e'::uuid, 'CH7050P'),
  ('481432f1-6762-4773-89cc-d25d83003a61'::uuid, 'CH7055PP', '77ce527b-0aa7-45b0-bb62-806f8ef3dcf4'::uuid, 'CH7055P'),
  ('881684e6-31dd-4708-a4bc-622fa98e2f1b'::uuid, 'CH7060PP', '9e65d6d4-f586-4018-a91c-cb907297f3de'::uuid, 'CH7060P'),
  ('21126b59-5ed0-4924-852e-1fc196084d62'::uuid, 'CJ110PP', 'd3839c2a-fb95-4c4c-9b84-fc49685f8ecd'::uuid, 'CJ110P'),
  ('cabc6258-88fd-4eb0-93da-217f4370b5fe'::uuid, 'CJ300PP', 'df18435c-0410-4ba9-bb85-815a30334868'::uuid, 'CJ300P'),
  ('ed7417ce-7e51-4043-8df7-bf9478981914'::uuid, 'CJ40025PP', '3bcff02e-95b3-4009-86fd-9b90f0e091f7'::uuid, 'CJ40025P'),
  ('3c524bc5-1228-41ca-995b-81a030ec92f5'::uuid, 'CJ40026PP', 'b16eabb8-6b54-4525-8632-2f95e487f90a'::uuid, 'CJ40026P'),
  ('2e81c747-887c-4a99-beae-78edd3023bcf'::uuid, 'CJ40035PP', 'abec5e6f-821b-4b64-8bcc-305e9ca33b56'::uuid, 'CJ40035P'),
  ('6a5c2b19-ed27-4b3d-b38b-db33eb117056'::uuid, 'CM0119PP', 'b93a4e7f-5c4b-4eff-a896-095310f1afda'::uuid, 'CM0119P'),
  ('4850f53b-a97d-4385-9154-42a2479367d9'::uuid, 'CM0119RPP', 'cf8b5ccf-788f-4ad5-b71d-8eb55adfc518'::uuid, 'CM0119RP'),
  ('f151e258-3450-4a5a-aaba-2815ebb5556a'::uuid, 'CM0300PP', '9a6557fa-5ac1-46aa-a009-e057bc39a4c2'::uuid, 'CM0300P'),
  ('e84cf796-0366-47a5-80fd-875d1c0b1630'::uuid, 'CM0300RPP', 'ca44d3bf-263c-4f72-8b32-c74f1a813152'::uuid, 'CM0300RP'),
  ('3ad742c1-89be-41b7-be08-ec6bdfdc022b'::uuid, 'CM1110CPP', '7df0bbb3-3143-459e-92d9-2589ce2eefc2'::uuid, 'CM1110CP'),
  ('3d15a4c0-12f4-4cdd-936c-0d98faaaed5a'::uuid, 'CM2630PP', '0bb18900-701d-4541-9f8b-a8275d39f242'::uuid, 'CM2630P'),
  ('69fc0212-5feb-4fb7-ac77-bd1458846d80'::uuid, 'CM2630RPP', '7bb2aea6-548c-49db-a1e0-250db40cb913'::uuid, 'CM2630RP'),
  ('ee66e855-4d40-4989-9973-e7af7cb72222'::uuid, 'CV100PP', 'a9ce0318-20e4-437b-92aa-e9000e3f9249'::uuid, 'CV100P'),
  ('4f02de5b-9386-4085-98f3-b9ab7bbae021'::uuid, 'CV150PP', '6d1451f6-30c5-4b1f-956d-40e1f716f39d'::uuid, 'CV150P'),
  ('e6cb24e9-0c02-4d2c-b891-d83525731ae3'::uuid, 'CV200PP', '6b3ace3a-0ea1-42eb-b445-6fe4d2832ebd'::uuid, 'CV200P'),
  ('1c230b3f-fc3c-40b0-91ca-17ff997e65eb'::uuid, 'CV300PP', '5a2776c5-2627-4db2-a858-e3c3b53be017'::uuid, 'CV300P'),
  ('227bcaca-2910-45a1-b13d-0399390743fa'::uuid, 'EM0114PP', 'db567e9a-da3b-4f7d-9a38-ef4163c4b796'::uuid, 'EM0114P'),
  ('cd4f3ab5-fde8-44b8-9fc3-18fbf9e68c6c'::uuid, 'EM0134PP', '052d664d-e317-4e47-9d92-d816fb49963b'::uuid, 'EM0134P'),
  ('14fb0ddf-03b4-46d4-b897-d0f2669e7441'::uuid, 'EM0135PP', 'b5a83125-3c9b-4c6e-82bd-c8a82ce1333f'::uuid, 'EM0135P'),
  ('2e276b71-5400-4a72-803c-6f8bb338c660'::uuid, 'EM1640PP', 'b0de60fa-8bc6-49d1-bcc0-7d2d20897bd9'::uuid, 'EM1640'),
  ('0eb78005-3bf9-4c6a-b285-8b133a30892c'::uuid, 'GA0132PP', 'd4f6cef2-0a42-418a-ad74-3a02499af2d0'::uuid, 'GA0132'),
  ('80026016-e011-4812-8907-a61609e67210'::uuid, 'GA5000PP', 'a014c640-e083-48f0-a997-b607d72c9754'::uuid, 'GA5000P'),
  ('c70a6779-78fb-4496-a2d4-4738042502ed'::uuid, 'GA5010PP', '0e099b1c-25a8-466d-a278-886d48c05cbb'::uuid, 'GA5010'),
  ('c42fea0d-8fc4-4f3f-af93-898cfee30eca'::uuid, 'GA5800PP', 'f998d2ea-b2cf-4eb1-a09c-ee48044551e2'::uuid, 'GA5800P'),
  ('4d9f6f0e-6751-4f88-ac99-f5e8749274fc'::uuid, 'GA5900PP', 'a72a7f2d-35ec-4c6a-a49e-d29cb51d1dc1'::uuid, 'GA5900P'),
  ('8d649dfd-ca30-4de1-8020-3f75fc277225'::uuid, 'GA8700PP', '956948d1-1bc9-4df7-bb3c-069e0eeb0c25'::uuid, 'GA8700P'),
  ('34ea8285-2b6e-43ec-b494-d950cc4212a0'::uuid, 'KC0200PP', 'a2ab09a8-2792-4c94-a44e-1ffeb6762205'::uuid, 'KC0200P'),
  ('221ce05f-dd5d-45aa-9eb0-23dce6d36fc8'::uuid, 'KC0201PP', '14067334-f523-48b1-b8de-ef1b3a5bfd84'::uuid, 'KC0201P'),
  ('ce5a5f5e-1312-435e-8156-5dec0af38bd4'::uuid, 'KCQ100PP', 'd20a59bb-f3c5-430d-8846-5eb8cc2cf38e'::uuid, 'KCQ100P'),
  ('69d90c99-2166-4c4b-838b-c84875a15eaf'::uuid, 'KF0100PP', 'd1c8385f-be48-4f57-9ca4-8f5c41f4ee3d'::uuid, 'KF0100P'),
  ('46ec6afb-d6de-4c06-9d8e-3a1fe755b0de'::uuid, 'KV0130PP', 'dd73764e-e399-4acb-b3ce-31a32a63e093'::uuid, 'KV0130P'),
  ('45ec05d1-e380-43e1-ac92-145a767aa144'::uuid, 'KV0140PP', 'eaa410fc-e643-4045-92ed-11cc0fb4c1e3'::uuid, 'KV0140P'),
  ('2efc918e-a659-459c-abdd-922419e9650c'::uuid, 'KV0150PP', 'aa21d139-dec7-4d58-89cc-eb33ec319768'::uuid, 'KV0150P'),
  ('02f09b32-0b61-407d-b1df-9126088cd5b1'::uuid, 'KWS100PP', '03854ce5-b90f-4c3d-97c4-6c72cc74972c'::uuid, 'KWS100P'),
  ('0e48471c-941e-42e7-9365-68540fbe0e75'::uuid, 'LF0200PP', '33eb1498-47f9-48b4-b512-18a583d517ec'::uuid, 'LF0200P'),
  ('87e17e73-e4d3-4a22-af4a-048d869c076b'::uuid, 'MC104PP', '152ca03e-d400-4ebf-bd39-039d19452133'::uuid, 'MC104P'),
  ('7f387701-05d5-4570-a496-bac938980528'::uuid, 'MC106PP', 'af6bbea0-233e-4684-bc36-79a1bf991ca8'::uuid, 'MC106P'),
  ('1b47423e-f984-4aeb-a42a-f453f5062eae'::uuid, 'MC110PP', 'e516d034-0acc-4808-bff3-5decf69aab3d'::uuid, 'MC110P'),
  ('9f8e29e6-bb23-41aa-a3dc-906121ebc20c'::uuid, 'MC120PP', '04a094d3-5a75-426e-983b-8772430e3796'::uuid, 'MC120P'),
  ('d35a77b3-ae7c-4ddd-83f7-ed1d1cd86ba0'::uuid, 'MC204PP', '6c004cc4-21cd-49b0-8153-e427cb2c6674'::uuid, 'MC204P'),
  ('444b066b-dc1c-49d5-90d9-45664afc4e4b'::uuid, 'MC206PP', 'ea97459a-fb25-4e1a-9b06-76ee15a8cefa'::uuid, 'MC206P'),
  ('8a793a26-6c1b-4b56-99c7-87f21dccf5a8'::uuid, 'MC209PP', '3ee645ed-ed61-42f7-a7fa-43ed559a753d'::uuid, 'MC209P'),
  ('f604db4b-c467-4724-8b4e-67cce0723e98'::uuid, 'MC222PP', '163bcea6-42ee-4707-b470-cf507cde612c'::uuid, 'MC222P'),
  ('a91871f8-3b55-4653-97a6-b1840f2bdb9a'::uuid, 'MC223PP', '625ba869-39a8-4862-ada1-0da9b74ea12c'::uuid, 'MC223P'),
  ('992fde5f-8152-459f-8dd6-0a4e61019ad1'::uuid, 'MC321PP', '279f443f-fed4-4342-b7cf-f1242a65a446'::uuid, 'MC321P'),
  ('90f027db-e3b7-4be9-ad4f-1108aac42b20'::uuid, 'MC360PP', 'e280ca40-9744-4e95-ba19-7c91a2704c4c'::uuid, 'MC360'),
  ('26f6ac80-8065-4d8b-b5ad-08b24305e7db'::uuid, 'MC380PP', '27bd8915-79be-47b1-beaf-0c295f95d34e'::uuid, 'MC380P'),
  ('ee0207be-7777-499d-be11-dfee318b00f1'::uuid, 'MC400PP', 'c7a87b41-1055-417e-8410-42b6f57abee2'::uuid, 'MC400P'),
  ('5cb35fab-bc49-4ded-9577-3ceb1321f78c'::uuid, 'MC430PP', '1e2df728-336d-44b3-ac7d-33b87adf13ba'::uuid, 'MC430P'),
  ('d3127a0d-442f-4a57-8392-d45e44b0ee43'::uuid, 'MC510PP', '1d09e50f-c28d-4a08-9f1b-0d91eb3de747'::uuid, 'MC510'),
  ('3e459a96-f473-4058-ab33-215a98a542d6'::uuid, 'MC511PP', 'c90820ed-b852-414c-bbbc-c658fbfe4566'::uuid, 'MC511P'),
  ('0f1b008f-072b-42d7-b3c3-a9d735215892'::uuid, 'MC514PP', '8029d3bc-9ba3-4132-8ea4-a9cebc796f68'::uuid, 'MC514P'),
  ('db5c4f72-f668-4ef7-90ab-4bac85cfd699'::uuid, 'MC520PP', '3d94dfde-ccb7-49d5-ae72-600f73ac6f8f'::uuid, 'MC520P'),
  ('cd94fe70-aecf-487f-aa0a-55524eb31726'::uuid, 'MC525PP', '064d12bf-8c70-493e-8bff-56407460fdb1'::uuid, 'MC525P'),
  ('efeec6e1-18e3-4413-bac8-698d9d8cede3'::uuid, 'MC530PP', '251ac764-e3ef-4e97-9fbf-cd2c735e5d49'::uuid, 'MC530P'),
  ('4f80fcf0-f8aa-4437-a1f2-d9256ed1b74a'::uuid, 'MC535PP', '658c6fdf-7bbf-44ce-a08d-5b33ef457e68'::uuid, 'MC535P'),
  ('a51d7a20-90f5-4448-96a0-e7652b493d1c'::uuid, 'MC540PP', 'b5fd9774-8a3c-41b6-b21a-c1da16d6ed54'::uuid, 'MC540P'),
  ('b67ccf0d-8c49-4cef-af22-a617920107f2'::uuid, 'MC545PP', '4511975d-4d80-4bff-86bb-ac7e8f0bb805'::uuid, 'MC545P'),
  ('490c31b7-dc7d-4c52-868a-d233d0998bb4'::uuid, 'MC560PP', 'f6fce387-d21d-438d-88d0-2bb5636a387b'::uuid, 'MC560P'),
  ('8b56ead3-8fd1-4fea-a65c-e3d971125e86'::uuid, 'MC565PP', 'e3458099-e5fc-4790-bb52-d1eea873efeb'::uuid, 'MC565P'),
  ('0de8f8ce-66c4-4a95-a3fa-7ab9d4465387'::uuid, 'MC570PP', '9b753227-a3ce-40dc-97f5-2b9631d3e3cc'::uuid, 'MC570P'),
  ('07390b3a-10f8-4951-9499-dc6d6a1ba847'::uuid, 'MC575PP', 'fb0687db-03f4-40bb-a51f-4bf962313148'::uuid, 'MC575P'),
  ('35dbc460-c502-4d5f-83cd-84f0ffe3ad49'::uuid, 'MC580PP', '04897c7f-b761-4306-a374-9acf56302c2a'::uuid, 'MC580P'),
  ('7d1c5a39-1265-46a3-82a4-abebfe7edb01'::uuid, 'MC585PP', 'b99a6a4a-b83a-48bd-a2ca-2093cc4fe362'::uuid, 'MC585P'),
  ('d3986a8f-9413-465e-b8c1-d7e312782cd2'::uuid, 'MC590PP', '8ed2abf1-544e-4418-9ece-383dc947458c'::uuid, 'MC590P'),
  ('0b8799f8-8cb8-4b9c-87ed-a0fa3300ec67'::uuid, 'MC595PP', 'f66b32a7-4a34-4fda-85e2-2c2dc9037a12'::uuid, 'MC595P'),
  ('b0fcf1d4-b992-48ec-8a78-34233b1544db'::uuid, 'MC600PP', '9e758ef3-34bd-44f4-af4b-13eb84eee02c'::uuid, 'MC600P'),
  ('222f7f89-f8a8-42a4-a164-cb54ef4d8948'::uuid, 'MC605PP', '2679e5c4-4576-4210-b54e-7e5eaedfe24b'::uuid, 'MC605P'),
  ('9096b23f-0413-4900-aa57-a7f403c33cd5'::uuid, 'MC610PP', 'bebc5760-2ce5-4641-b59d-a199acd45e64'::uuid, 'MC610P'),
  ('5bdbd59a-4256-4952-8e9c-d53d04bfa473'::uuid, 'MC615PP', '9d8d4d4c-68c9-4f9d-bf54-647139afc3b2'::uuid, 'MC615P'),
  ('43d55897-4517-42e5-8362-8a4bc187a533'::uuid, 'MC710PP', 'c373f628-e741-401d-b709-ff3cec1309ce'::uuid, 'MC710P'),
  ('bcc985de-1557-467a-b3f1-5351da077783'::uuid, 'ME510PP', 'e921e7ac-f4c7-4def-9bf2-64ca77f72900'::uuid, 'ME510P'),
  ('c6da13a5-7d6a-40a9-b679-346977d87b36'::uuid, 'ME520PP', '8376de38-12a0-42b2-b562-bca22056defb'::uuid, 'ME520P'),
  ('6f568015-a35b-4e83-89aa-137b52e4612c'::uuid, 'ME550PP', 'a333a12e-ba28-4ee9-bf07-7b8c3450498c'::uuid, 'ME550P'),
  ('3a47a4e2-744b-491a-abf0-122af049b2a9'::uuid, 'ME560PP', '876908fb-b867-4012-93be-54edaea14e76'::uuid, 'ME560P'),
  ('e3150208-1968-42a8-8153-ee4763fe746c'::uuid, 'ME575PP', '41ea4cf8-24e4-4888-9ea6-ba9bad9cc2fc'::uuid, 'ME575P'),
  ('45f84d1f-eddf-498e-ab63-b8d1854c9324'::uuid, 'MP350PP', 'abddb6e4-ad4b-4713-ad82-28450bd07eff'::uuid, 'MP350P'),
  ('31cedea7-834b-49a4-9cba-3ddbebb89406'::uuid, 'MV760PP', '10353314-e357-46f7-baf0-aa201d725f39'::uuid, 'MV760P'),
  ('92ce4039-1094-4eba-b549-3febac42f670'::uuid, 'NE080PP', '66df8721-7df6-4f1c-adfe-f89121574ea0'::uuid, 'NE080P'),
  ('80cd5c36-b17e-48bf-a4cf-7d1968712876'::uuid, 'NE081PP', '2b4fc69f-b318-40df-96bb-c8f1e57281e4'::uuid, 'NE081P'),
  ('84cf5e3f-543c-4178-89b9-8ced8c8bb690'::uuid, 'NE082PP', 'e964e745-ebbb-4485-b59a-d3e0afb27871'::uuid, 'NE082P'),
  ('6ae881be-e503-4645-8802-03b66fc6319f'::uuid, 'NE083PP', 'c5e52e6b-115e-49e0-97eb-030a9a31b31e'::uuid, 'NE083P'),
  ('63e0edc2-9a30-435f-9916-c2319a469a51'::uuid, 'NE084PP', '0e2cad9c-2c38-4e85-af52-2c9a778b08cf'::uuid, 'NE084P'),
  ('3e9f2cd2-9375-4d78-bcdc-b43f1be9ec35'::uuid, 'NE101PP', 'fbe9aa18-6a58-4f86-a873-50fffaf56715'::uuid, 'NE101'),
  ('d209e85c-f6e2-40f0-a437-3e70c3682b4f'::uuid, 'NE108PP', 'da20f008-2391-42f0-9a5c-054105385f48'::uuid, 'NE108P'),
  ('905db075-1e8a-460e-a6b5-130a8f91e026'::uuid, 'NERU613PP', '4a4c89bd-f4ab-4d5d-a318-9012c29a9603'::uuid, 'NERU613P'),
  ('ef4c1bc4-98cb-4002-b7b0-a6b200e7fbc2'::uuid, 'PC700PP', '4e11a636-9fbf-42da-9123-7c3597b35ae3'::uuid, 'PC700P'),
  ('59f3df80-53a2-46e3-90fc-4e075b57c842'::uuid, 'PCL120PP', '41502290-52fc-4150-abca-dbe73daf824e'::uuid, 'PCL120P'),
  ('21a7ed44-6fc3-4acb-a70d-ac64364e4734'::uuid, 'PL01PP', 'ef9aa8e6-16b0-4dac-bd38-df97028a5709'::uuid, 'PL01P'),
  ('bcb0a542-ca19-45c3-88b7-64d8d4cc4b4c'::uuid, 'PL02PP', '9fb30918-8d62-4f25-90f1-300c2eb51584'::uuid, 'PL02P'),
  ('5bc7053d-d0df-486c-9171-8de7f52a9892'::uuid, 'PL04PP', '9c2bb83a-7c05-4e77-98c3-fbf6c62f56c0'::uuid, 'PL04'),
  ('84774867-af7e-43ec-8d39-23f6f437f5fe'::uuid, 'PL05PP', '74206e95-7a3c-42e9-b698-7604bc6a0eff'::uuid, 'PL05'),
  ('e10eb209-57b0-4edc-b3ab-e4b8e76303d6'::uuid, 'UMI1000PP', '57376af0-cec5-46b9-8259-f7ee81768397'::uuid, 'UMI1000P'),
  ('2f68fdce-ad8c-4b6c-b71f-744ff454d966'::uuid, 'UMI2000PP', 'a814daa6-8866-42d3-8139-9a078a4e05de'::uuid, 'UMI2000P'),
  ('3b8edd03-b4b7-4bc5-925a-4a9f06bb576b'::uuid, 'UMI3000PP', '54efc8c5-6760-4233-a95a-9cbb1831a767'::uuid, 'UMI3000P'),
  ('17bb58b7-ddcb-4289-ad77-e158ace248a2'::uuid, 'UMI4000PP', '59815780-46e2-471b-87a2-39f84bd68f15'::uuid, 'UMI4000P');

CREATE TEMP TABLE _pp_alvo ON COMMIT DROP AS
SELECT x.* FROM _pp x
  JOIN public.products c ON c.id = x.copia_id AND c.sku = x.copia_sku AND c.is_active AND c.deleted_at IS NULL
  JOIN public.products r ON r.id = x.real_id AND r.sku = x.real_sku AND r.deleted_at IS NULL
                        AND r.is_active;  -- o produto continua no site pelo anuncio real

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_asia_pp_20261208 AS
SELECT p.id AS product_id, p.is_active, p.description, p.description_packaging_info, p.locked_fields, now() AS saved_at
  FROM public.products p
 WHERE p.id IN (SELECT copia_id FROM _pp_alvo UNION SELECT real_id FROM _pp_alvo);

ALTER TABLE public._bkp_asia_pp_20261208 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_asia_pp_20261208 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_asia_pp_20261208 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_asia_pp_20261208 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_asia_pp_20261208 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_asia_pp_20261208 IS
  'Descricao/embalagem dos produtos reais da Asia antes da 20261208180000 (rollback). Sem acesso pelo app.';

-- 1. Descricao: so quando o produto real esta sem
UPDATE public.products r
   SET description = c.description
  FROM _pp_alvo x JOIN public.products c ON c.id = x.copia_id
 WHERE r.id = x.real_id
   AND coalesce(trim(r.description), '') = ''
   AND coalesce(trim(c.description), '') <> '';

-- 2. Embalagem do fornecedor: so quando o produto real esta sem
UPDATE public.products r
   SET description_packaging_info = c.description_packaging_info
  FROM _pp_alvo x JOIN public.products c ON c.id = x.copia_id
 WHERE r.id = x.real_id
   AND coalesce(r.description_packaging_info->>'packing_raw', '') = ''
   AND c.description_packaging_info->>'packing_raw' IS NOT NULL;

-- 3. Pede a desativacao das copias. Nada e desativado aqui: produto so e desativado depois de
--    aprovacao humana (regra do dono). Os pedidos entram como 'pending' no fluxo que ja existe
--    (tela /admin/descontinuados -> fn_approve_product_deactivation, que exige admin).
INSERT INTO public.product_deactivation_requests
  (product_id, supplier_id, supplier_reference, product_name, reason, reason_code, notes,
   requested_by, requested_by_name, status)
SELECT c.id, c.supplier_id, c.supplier_reference, c.name,
       'Cópia criada pela importação da Asia (o pai entrou como variação). O produto real continua ativo no site: '
         || x.real_sku || '.',
       'duplicate',
       'migration 20261208180000; produto real ' || x.real_id::text,
       NULL, 'Migration 20261208180000 (aguarda aprovação humana)', 'pending'
  FROM _pp_alvo x
  JOIN public.products c ON c.id = x.copia_id
 WHERE NOT EXISTS (SELECT 1 FROM public.product_deactivation_requests r
                    WHERE r.product_id = x.copia_id AND r.status = 'pending');

DO $$
DECLARE v_alvo integer; v_ped integer; v_inativas integer;
BEGIN
  SELECT count(*) INTO v_alvo FROM _pp_alvo;
  SELECT count(*) INTO v_ped FROM public.product_deactivation_requests r JOIN _pp_alvo x ON x.copia_id = r.product_id
   WHERE r.status = 'pending';
  SELECT count(*) INTO v_inativas FROM _pp_alvo x JOIN public.products c ON c.id = x.copia_id WHERE NOT c.is_active;
  IF v_inativas > 0 THEN
    RAISE EXCEPTION '% copias foram desativadas sem aprovacao humana', v_inativas;
  END IF;
  RAISE NOTICE 'Asia PP: % copias na lista, % com pedido de desativacao pendente (aguardam aprovacao em /admin/descontinuados)',
    (SELECT count(*) FROM _pp), v_ped;
END $$;
