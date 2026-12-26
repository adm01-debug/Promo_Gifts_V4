-- Rollback de supabase/migrations/20270103150000_enderecos_dos_destinos_de_evento.sql
-- Volta o endereco de mentira so nos destinos ainda desligados.
update public.evento_destinos
   set url = 'https://placeholder.invalid/functions/v1/eventos-inbox'
 where nome in ('champions', 'singu')
   and not ativo;
