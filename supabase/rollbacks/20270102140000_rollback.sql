-- Rollback de 20270102140000_fecha_rpc_de_segredo_e_custo_no_estoque.sql
-- De proposito NAO devolve os privilegios anteriores: isso reexporia custo ou credencial de fornecedor a usuario
-- comum (AGENTS.md, "Informacao restrita").
-- Se um fluxo legitimo parar: nova migration revisada, concedendo so o EXECUTE ou a coluna nao sensivel que faltar.
DO $rb$
BEGIN
  RAISE NOTICE 'rollback de 20270102140000: nenhum privilegio reaberto';
END
$rb$;
