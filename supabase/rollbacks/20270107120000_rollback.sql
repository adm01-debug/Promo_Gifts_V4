-- Desfaz 20270107120000_kits_em_destaque.sql.
-- Fecha a gravacao e a leitura. A tabela e a selecao gravada ficam (retirar apagaria o dado);
-- reaplicar a migration devolve o acesso. Reaplicavel. Nao apaga linha nenhuma.
drop function if exists public.set_kit_templates_featured(uuid[], uuid[]);
drop policy if exists kit_template_featured_select on public.kit_template_featured;
do $$
begin
  if to_regclass('public.kit_template_featured') is not null then
    revoke all on public.kit_template_featured from public, anon, authenticated;
  end if;
end $$;
