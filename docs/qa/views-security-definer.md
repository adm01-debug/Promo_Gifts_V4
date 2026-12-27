# Views `SECURITY DEFINER` de `public`

Views sem `security_invoker` rodam com o dono da view e ignoram a RLS das tabelas de baixo.

- **Registro das revisadas e aceitas:** `REVIEWED_SECURITY_DEFINER_VIEWS` em `scripts/check-supabase-linter.mjs`
  (com o motivo em comentário). O `supabase-linter-gate` falha quando aparece uma fora da lista.
- **Retrato atual** (somente leitura):

```sql
SELECT c.relname, has_any_column_privilege('anon', c.oid, 'select') AS sem_login,
       has_any_column_privilege('authenticated', c.oid, 'select') AS logado
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'v'
  AND NOT coalesce(c.reloptions::text, '') ~ 'security_invoker=(true|on|1)'
ORDER BY 1;
```

View nova: criar com `security_invoker = true`. Exceção entra na lista acima, com o motivo, na mesma PR.
