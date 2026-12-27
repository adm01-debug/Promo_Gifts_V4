-- Rollback de 20270102147000_contas_de_teste_desativadas.sql
-- Devolve cada conta ao estado guardado. A lista fica.
update public.profiles p set is_active = c.estava_ativa
  from ops.contas_de_teste_desativadas c where c.user_id = p.user_id and p.is_active is distinct from c.estava_ativa;
update auth.users u set banned_until = c.bloqueio_anterior
  from ops.contas_de_teste_desativadas c where c.user_id = u.id and u.banned_until is distinct from c.bloqueio_anterior;
