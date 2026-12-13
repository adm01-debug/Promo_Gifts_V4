-- 20261211014000 — Medallion 4.2c: security_barrier nas duas views públicas do catálogo
--
-- Com security_barrier, filtro de quem consulta (função barata ou com efeito colateral) não é
-- avaliado antes das condições da própria view, então não dá para "espiar" linhas que a view esconde.
-- Plano v3.3, bloco 4.2: só security_barrier. NUNCA security_invoker = true nestas duas (BASE:61016):
-- elas servem dados que o leitor não lê direto nas tabelas.
--
-- Usa ALTER VIEW ... SET, que não recria a view nem muda o corpo (v_products_public tem 39
-- dependentes e acabou de ganhar has_video na 20261220195500). Antes, confere que a opção
-- security_invoker continua false. Idempotente.


DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
     WHERE c.oid IN ('public.v_products_public'::regclass, 'public.v_suppliers_public'::regclass)
       AND 'security_invoker=true' = ANY (COALESCE(c.reloptions, '{}'))
  ) THEN
    RAISE EXCEPTION '4.2c: security_invoker=true encontrado; parar e revisar (proibido nestas views)';
  END IF;
END
$$;

ALTER VIEW public.v_products_public SET (security_barrier = true);
ALTER VIEW public.v_suppliers_public SET (security_barrier = true);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
     WHERE c.oid IN ('public.v_products_public'::regclass, 'public.v_suppliers_public'::regclass)
       AND NOT ('security_barrier=true' = ANY (COALESCE(c.reloptions, '{}'))
                AND 'security_invoker=false' = ANY (COALESCE(c.reloptions, '{}')))
  ) THEN
    RAISE EXCEPTION '4.2c: opções finais diferentes de security_barrier=true e security_invoker=false';
  END IF;
END
$$;

