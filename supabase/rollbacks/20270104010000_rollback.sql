-- Rollback de 20270104010000_gravacao_do_fornecedor.sql
--
-- Apaga o que a migration criou. Dados das regras vao junto; se houver proposta com
-- engraving_rule_id preenchido, as colunas de quote_items primeiro.

drop policy if exists engraving_supply_settings_select on public.engraving_supply_settings;
drop policy if exists engraving_supply_settings_update on public.engraving_supply_settings;
drop policy if exists engraving_supply_rules_select on public.engraving_supply_rules;
drop policy if exists engraving_supply_rules_insert on public.engraving_supply_rules;
drop policy if exists engraving_supply_rules_update on public.engraving_supply_rules;
drop policy if exists engraving_supply_rules_history_select on public.engraving_supply_rules_history;

drop function if exists public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric);

drop trigger if exists trg_engraving_supply_rules_history on public.engraving_supply_rules;
drop trigger if exists trg_engraving_supply_rules_stamp on public.engraving_supply_rules;
drop function if exists public.fn_engraving_supply_history();
drop function if exists public.fn_engraving_supply_stamp();

alter table public.quote_items
  drop column if exists engraving_source,
  drop column if exists engraving_technique_group,
  drop column if exists engraving_reason,
  drop column if exists engraving_reason_text,
  drop column if exists engraving_rule_id,
  drop column if exists engraving_sale_unit_extra,
  drop column if exists engraving_included_text,
  drop column if exists engraving_terms;

alter table public.quote_item_personalizations
  drop column if exists supplier_engraved;

drop table if exists public.engraving_supply_rules_history;
drop table if exists public.engraving_supply_rules;
drop table if exists public.engraving_supply_settings;