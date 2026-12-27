-- Rollback de 20270103215000_custo_e_compartilhamento_por_outros_caminhos.sql
-- De proposito NAO devolve a leitura de custo nem a escrita de aviso em nome do sistema.
drop function if exists public.fn_custos_embalagem_inclusa(uuid);
drop policy if exists "Sellers can manage own kit share tokens" on public.kit_share_tokens;
create policy "Sellers can manage own kit share tokens" on public.kit_share_tokens for all to authenticated
  using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()));
