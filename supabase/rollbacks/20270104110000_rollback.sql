-- Rollback de 20270104110000_tabela_de_gravacao_sem_login.sql
-- De proposito NAO devolve a leitura sem login: contrato em AGENTS.md, "Informacao restrita".
-- Se alguma tela parar com permission denied antes do login, a correcao e na consulta da tela.
DO $rb$
BEGIN
  RAISE NOTICE 'rollback de 20270104110000: nenhum privilegio reaberto';
END
$rb$;
