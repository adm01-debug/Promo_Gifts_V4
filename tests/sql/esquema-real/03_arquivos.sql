-- Arquivos guardados (buckets de mockup): cada um mexe só no que é seu.
begin;
\ir _lib.sql

-- Políticas de storage refeitas a partir das migrations (erros de objetos antigos são esperados).
-- art-files fica de fora: a produção removeu políticas antigas fora do histórico reproduzível.
do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;
\set ON_ERROR_STOP off
\set ON_ERROR_ROLLBACK on
set local client_min_messages = panic;
\o /dev/null
\i :storage
\o
\set ON_ERROR_STOP on
\set ON_ERROR_ROLLBACK off
reset role;
reset client_min_messages;
set local search_path = public, extensions;

insert into storage.buckets (id, name, public)
  select b, b, false from unnest(array['mockup-assets','mockup-art-files']) b
  on conflict (id) do nothing;
insert into storage.objects (bucket_id, name, owner)
  select b, pg_temp.u(p) || '/' || p || '.png', pg_temp.u(p)
  from unnest(array['mockup-assets','mockup-art-files']) b, unnest(array['vendA','vendB']) p;

create function pg_temp.sql_ver(b text) returns text language sql as $$
  select format('select 1 from storage.objects where bucket_id = %L', b) $$;
create function pg_temp.sql_de_b(acao text, b text) returns text language sql as $$
  select format('%s where bucket_id = %L and name like %L', acao, b, pg_temp.u('vendB') || '/%') $$;

select pg_temp.confere(b || ': A vê só o próprio arquivo', pg_temp.tenta('vendA', pg_temp.sql_ver(b)), '1'),
       pg_temp.negado(b || ': visitante não lista', pg_temp.tenta('anon', pg_temp.sql_ver(b))),
       pg_temp.negado(b || ': A não altera arquivo de B', pg_temp.tenta('vendA', pg_temp.sql_de_b('update storage.objects set version = ''x''', b))),
       pg_temp.negado(b || ': A não apaga arquivo de B', pg_temp.tenta('vendA', pg_temp.sql_de_b('delete from storage.objects', b)))
from unnest(array['mockup-assets','mockup-art-files']) b;

select pg_temp.confere(b || ': A não envia para a pasta de B',
         pg_temp.tenta('vendA', format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)', b, pg_temp.u('vendB') || '/invasao.png', pg_temp.u('vendB'))), 'erro:42501'),
       pg_temp.confere(b || ': A envia para a própria pasta',
         pg_temp.tenta('vendA', format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)', b, pg_temp.u('vendA') || '/novo.png', pg_temp.u('vendA'))), '1')
from unnest(array['mockup-assets','mockup-art-files']) b;

select pg_temp.confere('mockup-art-files: supervisor vê o arquivo do vendedor', pg_temp.tenta('supervisor', pg_temp.sql_ver('mockup-art-files')), '3');

\ir _fim.sql
rollback;
