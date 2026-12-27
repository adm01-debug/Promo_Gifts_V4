-- Salvar algo que outra pessoa acabou de mudar passa a responder na hora, com aviso claro.
--
-- Rollback: supabase/rollbacks/20270103205700_rollback.sql
--
-- Causa: oito funcoes avisavam o conflito com o codigo 40001, que a API entende como "tente de novo" e repete a
-- chamada sem parar. PT409 e o codigo que a API devolve como conflito (HTTP 409), uma vez so.
-- Troca so o codigo, na definicao que estiver no banco. Em update_quote_transactional troca tambem o texto do aviso
-- e recupera os acentos que chegaram quebrados. O site aceita os dois codigos.
-- Aplicar depois da 20270103205600, que redefine uma das oito. Nao muda dado nem permissao. Reaplicavel.

do $$
declare
  r record;
  v_def text;
  v_x constant text := chr(65533);
begin
  for r in
    select p.oid, p.proname
      from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and p.proname in ('update_quote_transactional', 'respond_discount_approval_transactional',
                         'save_custom_kit_atomic', 'magazine_add_items_atomic', 'magazine_remove_items_atomic',
                         'magazine_reorder_items_atomic', 'magazine_duplicate_v2', 'magazine_lock_v2')
     order by p.proname
  loop
    v_def := replace(pg_catalog.pg_get_functiondef(r.oid), '''40001''', '''PT409''');
    if r.proname = 'update_quote_transactional' then
      v_def := regexp_replace(v_def,
        '''Conflito de vers.o: or.amento foi modificado[^'']*'',\s*_current_version,\s*_expected_version USING',
        '''Outra pessoa mudou este orçamento. Abra de novo para ver a versão atual.'' USING');
      v_def := replace(v_def, 'Or' || v_x || 'amento n' || v_x || 'o encontrado', 'Orçamento não encontrado');
      v_def := replace(v_def, 'Conflito de vers' || v_x || 'o durante atualiza' || v_x || v_x || 'o dos itens',
                              'Outra pessoa mudou os itens deste orçamento. Abra de novo para ver a versão atual.');
      v_def := replace(v_def, 'Or' || v_x || 'amento %s editado', 'Orçamento %s editado');
      if v_def like '%' || v_x || '%' or v_def not like '%Outra pessoa mudou este orçamento.%' then
        raise exception 'update_quote_transactional mudou de texto desde a revisao: conferir antes de aplicar';
      end if;
    end if;
    execute v_def;
  end loop;

  select string_agg(p.proname, ', ') as nomes into r
    from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosrc like '%''40001''%';
  if r.nomes is not null then
    raise exception 'ainda usam 40001: %', r.nomes;
  end if;
end $$;
