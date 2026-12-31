-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103205700_conflito_de_versao_responde_409.sql
-- Volta so o codigo; os textos corrigidos ficam. Atencao: com 40001 a API volta a repetir a chamada sem parar.
do $$
declare
  r record;
begin
  for r in
    select p.oid
      from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosrc like '%''PT409''%'
       and p.proname in ('update_quote_transactional', 'respond_discount_approval_transactional',
                         'save_custom_kit_atomic', 'magazine_add_items_atomic', 'magazine_remove_items_atomic',
                         'magazine_reorder_items_atomic', 'magazine_duplicate_v2', 'magazine_lock_v2')
  loop
    execute replace(pg_catalog.pg_get_functiondef(r.oid), '''PT409''', '''40001''');
  end loop;
end $$;
commit;
