-- Resgatado de banco Docker orfao (esquema 5faab3b61960); NAO e migration.
-- Itens: POLICY:uo_self
-- Origem: 6a5ba8b17a48/postgres

CREATE POLICY uo_self ON public.user_organizations FOR SELECT USING ((user_id = ( SELECT auth.uid() AS uid)));

