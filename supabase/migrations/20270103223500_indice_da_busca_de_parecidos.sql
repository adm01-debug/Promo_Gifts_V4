-- transaction: none
-- (CREATE INDEX CONCURRENTLY nao roda dentro de transacao. O opt-out exige a linha de aprovacao com o nome do dono, adicionada no
--  momento da aplicacao, nunca antes.)
-- Rollback: supabase/rollbacks/20270103223500_rollback.sql
--
-- Indice da busca por nome parecido (fn_produtos_parecidos, da 20270103223000). Sem ele cada item fora do catalogo le os 8 mil
-- produtos: 121 ms em producao, medidos em 27/12/2026. Com ele, 5 a 25 ms na copia, com os mesmos nomes e o mesmo resultado.
-- Aplicar depois da 20270103223000 e antes de ligar quote_commercial_rules.manual_item_mode = 'automatico'.
-- Criar leva menos de 1 s na copia e nao bloqueia gravacao.
create index concurrently if not exists products_texto_de_busca_idx
  on public.products using gin (public.fn_texto_de_busca(name) extensions.gin_trgm_ops) where is_active;
