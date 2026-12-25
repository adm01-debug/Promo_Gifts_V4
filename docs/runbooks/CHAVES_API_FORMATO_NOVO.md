# Runbook — Migração para o novo formato de chaves do Supabase

Projeto Gold SSOT: `doufsxqlfjyuvxuezpln`. Preparado em 2026-12-24 por leitura do repositório e do inventário de
2026-12-21 (`inventario/estado/`). O banco vivo **não** foi consultado; o que depende dele está marcado "conferir".

As chaves legadas (`anon` e `service_role`, em JWT) dão lugar a `sb_publishable_*` (front) e `sb_secret_*` (servidor).
As legadas só deixam de valer quando são **desligadas no painel**. O desligamento vale para as duas juntas, é
reversível em um clique e não derruba quem está logado (o `JWT_SECRET` das sessões não muda).

> **Não desligar antes dos passos 1 a 4.** Hoje o próprio site e pelo menos um outro sistema dependem da chave `anon`
> legada.

## Quem depende da chave legada

| Consumidor | Onde | O que acontece se desligar sem trocar |
|---|---|---|
| Front do Promo Gifts | `src/integrations/supabase/client.ts` (`CANONICAL_ANON_KEY`) é o valor usado quando `VITE_SUPABASE_PUBLISHABLE_KEY` não existe no build | site e login param |
| Rotinas `generate-blurhashes` e `hash-product-images` | `public.get_edge_anon_key()` devolve a chave legada fixa no corpo | as duas rotinas podem levar 401 no gateway |
| Promo Design V2 | `src/lib/external-supabase.ts` (chave fixa no código) | imagens de produto somem de lá |
| Outros leitores do catálogo (Promo Brindes V1 e Premium, Brindes Sicoob, Loggi Flow, Promo Supply) | variáveis de ambiente de cada um | conferir uma a uma |

As demais rotinas agendadas usam `x-cron-secret`; as edges comparam a chave de serviço com a própria env. Não mudam.

## Passo a passo

1. **Vercel, produção do Promo Gifts:** criar `VITE_SUPABASE_PUBLISHABLE_KEY` com a chave `sb_publishable_` atual do
   painel e publicar. Em 2026-12-24 o projeto na Vercel não listava nenhuma variável de produção, então o build cai no
   valor fixo de `client.ts`. Provar: no navegador, as chamadas saem com `apikey: sb_publishable_…`.
2. **Secrets do GitHub:** `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ANON_KEY` (publicável) e
   `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_`).
3. **Banco:** gravar a chave publicável no Vault com o nome `edge_publishable_key` e trocar o corpo da função por
   migration própria, aplicada pelo `db-apply-migration.yml`. O SQL está abaixo e não entrou em `supabase/migrations/`
   agora porque o recibo obrigatório em `MIGRATIONS_SYNC_LOG.md` está em edição por várias PRs abertas.

   ```sql
   CREATE OR REPLACE FUNCTION public.get_edge_anon_key()
   RETURNS text
   LANGUAGE sql STABLE SECURITY DEFINER
   SET search_path TO ''
   AS $$
     SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'edge_publishable_key';
   $$;
   REVOKE ALL ON FUNCTION public.get_edge_anon_key() FROM PUBLIC, anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.get_edge_anon_key() TO service_role;
   ```

   Conferir antes (só contagem, nunca o valor):

   ```sql
   SELECT count(*) FROM cron.job WHERE active AND command LIKE '%eyJ%';
   SELECT proname FROM pg_proc WHERE prosrc LIKE '%eyJhbGciOi%';
   SELECT nullif(current_setting('app.supabase_service_role_key', true), '') IS NOT NULL;
   ```

   A última cobre `retry_failed_webhook_deliveries()`, que lê essa configuração.
4. **Outros sistemas** da tabela acima: trocar a chave e publicar cada um.
5. Supabase → Settings → API Keys → Legacy → **Disable**.
6. Provar em até 5 minutos: login e catálogo no Promo Gifts; imagem de produto no Promo Design; um ciclo de
   `generate-blurhashes` com 200; nenhuma onda de 401 nos logs.
7. Se algo falhar: mesmo painel → **Re-enable**. Volta em segundos, sem deploy.
8. Depois de uma semana estável: trocar `CANONICAL_ANON_KEY` em `client.ts` pela chave publicável.
