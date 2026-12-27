-- Rollback de 20270103215000_custo_por_outros_caminhos.sql
-- De proposito NAO devolve a leitura de custo nem a escrita de aviso em nome do sistema.
drop function if exists public.fn_custos_embalagem_inclusa(uuid);
