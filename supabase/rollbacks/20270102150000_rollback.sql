-- Rollback de 20270102150000_suppliers_leitura_por_coluna.sql
-- De proposito NAO devolve os privilegios anteriores: isso reexporia custo ou credencial de fornecedor a usuario
-- comum (AGENTS.md, "Informacao restrita").
-- Se uma tela parar com permission denied: ajustar a consulta; coluna nao sensivel que faltar vai em nova migration.
DO $rb$
BEGIN
  RAISE NOTICE 'rollback de 20270102150000: nenhum privilegio reaberto';
END
$rb$;
