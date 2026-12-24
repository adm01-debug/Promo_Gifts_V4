# SPOT - coleta diaria do catalogo

Como o catalogo de produtos da SPOT sai do feed do fornecedor e chega ao site, e o que
acontece com o produto que o fornecedor descontinuou.

- Migration: `supabase/migrations/20261213150000_spot_catalog_daily_sync.sql`
- Rollback: `supabase/rollbacks/20261213150000_rollback.sql`
- Harness: `tests/sql/spot-catalog-sync/`
- Cron: `spot-catalog-daily-sync` (`15 * * * *`, chave de advisory lock `311214`)

## Por que existe

O catalogo ficou parado cinco meses. Medido em producao em 2026-12-13, somente leitura:

| Sintoma | Numero |
| --- | --- |
| `max(supplier_products_raw.processed_at)` da SPOT | `2026-06-26 06:40` |
| Linhas Bronze com `updated_at` posterior ao processamento | 3.671 |
| Jobs de cron que chamavam `fn_spot_process_batch`/`fn_spot_process_ref` | 0 |
| Produtos ativos na base | 1.220 de 1.233 |
| Referencias no feed `OptionalsComplete` | 1.279 (3.776 SKUs) |
| Produtos ativos sem correspondencia no feed | 83 |

Duas causas independentes, ambas cobertas aqui:

1. **Nada puxava o feed de produtos.** Os crons existentes da SPOT cuidavam so de estoque
   (`spot-stock-collect-dispatch`, `spot-stock-collect-harvest`, `spot-stock-fast-sync`),
   de imagem (`spot-relink-family-images`) e de saude (`spot-health-check-daily`).
2. **Descontinuado nao tinha sinal.** O endpoint `CanceledProducts` responde HTTP 200 com
   `{"CanceledProducts":null,"Count":0,"ErrorCode":2,"ErrorMessage":"There was a problem with your request."}`
   em todas as variacoes testadas (`lang=PT`, `date`, `sinceDate`, `UpdateDate`); a forma
   singular `CanceledProduct` devolve HTML. Cancelado, portanto, nao tem evento: o produto
   apenas deixa de aparecer no feed.

## Fluxo

```
cron spot-catalog-daily-sync (:15 de toda hora)
  -> fn_cron_safe_run(311214, statement_timeout 900s, advisory lock)
     -> fn_spot_catalog_collect_sync(force := false, promote := 400)
        guard de frescor: ultima fase 'ingest ok' < 20h ? so promove pendentes e sai
        1. auth      GET AuthenticateClient?accessKey=<Vault>  -> Token
        2. fetch     GET OptionalsComplete?token=<T>&lang=PT   -> ~31 MB, 3.776 SKUs
        3. ingest    fn_ingest_bronze_batch('STRICKER','products',run_id,items)
        4. promote   fn_spot_catalog_promote_pending(limit)
        5. deactivate fn_spot_catalog_deactivate_absent(run_id, items, min_ratio := 0.9)
```

Cada fase grava uma linha em `spot_catalog_collect_log` (`phase`, `status`,
`http_status`, `items_count`, `bytes_received`, `result`). A fase `ingest` com `status='ok'`
e a referencia de frescor.

### Etapa 3 - Bronze

`fn_ingest_bronze_batch` ja existia e e o ponto de entrada reutilizavel: aceita
`products`/`stock`/`customization` e roteia para `insert_supplier_product_raw`, que faz
`ON CONFLICT (supplier_id, supplier_reference)` e compara `content_hash`. Quando o cadastro
mudou, a linha volta para `status='pending'`; quando so o "visto agora" mudou, o trigger
`fn_spr_before_write` grava `import_batch_id`/`imported_at` e descarta o resto.

### Etapa 4 - Prata e Ouro

`fn_spot_catalog_promote_pending` seleciona as referencias distintas com
`status='pending'` e chama `fn_spot_process_ref`, que orquestra
`fn_standardize_raw` -> `fn_standardize_variant` -> `fn_spot_silver_enrich` ->
`fn_promote_padronizacao` -> `fn_promote_variants_of_parent` ->
`fn_spot_variant_repl_enrich` -> `fn_spot_print_positions` -> `fn_spot_gold_enrich` ->
`fn_spot_reconcile_variant_to_legacy`.

**O passo que faltava:** `fn_spot_process_ref` nao marca o Bronze como processado.
Sem fechar o ciclo, a fila de `pending` nunca esvazia e o lote reprocessaria as mesmas
referencias todo dia. Por isso `fn_spot_catalog_promote_pending` faz, para cada referencia
que devolveu `success=true`:

```sql
UPDATE public.supplier_products_raw
   SET status = 'processed'::public.supplier_raw_status,
       processed_at = now()
 WHERE supplier_id = <SPOT> AND raw_data->>'ProdReference' = <ref>
   AND status = 'pending'::public.supplier_raw_status;
```

O trigger `fn_spr_before_write` nao descarta esse UPDATE porque ele compara `status`
(`NEW.status IS NOT DISTINCT FROM OLD.status` faz parte do short-circuit de "sem mudanca
real") e grava `processed_at` quando o status passa a `processed`. Referencia que falhou
continua `pending` e e tentada no ciclo seguinte; a mensagem fica em
`spot_catalog_collect_log.result.error_samples` (as 10 primeiras).

### Etapa 5 - Descontinuado por ausencia

`fn_spot_catalog_deactivate_absent(run_id, items, min_ratio)`:

- carrega as referencias do feed em tabela temporaria;
- **trava de sanidade**: se `feed_refs < ceil(base_refs * min_ratio)`, devolve
  `{"skipped":"feed_truncado"}` e nao altera nada. Base = referencias distintas no Bronze
  da SPOT. Com `min_ratio` 0,9, um feed de metade do tamanho (erro de upstream, resposta
  cortada) nao derruba o catalogo;
- desativa (`products.is_active = false`) todo produto ativo cuja `supplier_reference` nao
  aparece no feed e registra `deactivated` em `spot_catalog_absent_log`;
- reativa (`is_active = true`) o produto que **este mecanismo** desativou e voltou ao feed,
  registrando `reactivated`. Produto inativo por decisao humana nao e tocado.

Nunca ha desativacao por um unico ciclo "estranho": a trava roda antes de qualquer escrita e
o movimento fica registrado, com o `run_id`, em `spot_catalog_absent_log`.

`optionalscomplete` nao tem endpoint de cancelados; a ausencia no feed e o unico sinal
disponivel. Por isso a regra vale para o catalogo inteiro: referencias ativas que nao estao
no feed sao tratadas como descontinuadas.

## Cota da API

| Feed | Cota | Uso aqui |
| --- | --- | --- |
| `AuthenticateClient` | barato, ja usado 24x/dia pelo coletor de estoque | 1 por ciclo que baixa |
| `OptionalsComplete` | 22 leituras/dia | 1 por dia (guard de 20h) |

O guard de 20 h e o que impede o cron horario de consumir a cota: um download bem-sucedido
bloqueia os 23 ciclos seguintes, que apenas promovem pendentes. `p_force := true` ignora o
guard e existe para recuperacao manual (ex.: depois de corrigir um erro de ingestao).

## Operacao

```sql
-- ultimo ciclo bem-sucedido
SELECT phase, status, items_count, bytes_received, finished_at
FROM public.spot_catalog_collect_log
ORDER BY started_at DESC LIMIT 10;

-- fila de promocao
SELECT count(DISTINCT raw_data->>'ProdReference')
FROM public.supplier_products_raw
WHERE supplier_id = public.fn_resolve_supplier('STRICKER')
  AND status = 'pending';

-- quem saiu do catalogo e por que
SELECT supplier_reference, action, detected_at
FROM public.spot_catalog_absent_log
ORDER BY detected_at DESC LIMIT 20;

-- recuperacao manual (ignora o guard de frescor)
SELECT public.fn_spot_catalog_collect_sync(true, 800);
```

`spot_catalog_collect_log` e `spot_catalog_absent_log` sao leitura para `authenticated`
(RLS habilitada, policy `USING (true)`) e escrita so pelo dono da funcao; `anon` nao tem
privilegio. As tres funcoes novas sao `SECURITY DEFINER` com `search_path` fixo e `EXECUTE`
apenas para `postgres`/`service_role`.

## Gotchas

1. `fn_spot_process_ref` nao marca o Bronze. Sem o UPDATE do promote, a fila nunca esvazia.
2. `insert_supplier_product_raw` marca `pending` quando o hash muda, mas nao zera
   `processed_at`; so o promote faz isso.
3. `CanceledProducts` esta inoperante (`ErrorCode 2`). Nao gaste chamada nele.
4. O feed tem 230 campos por SKU e ~31 MB: o `statement_timeout` do cron precisa ser 900 s.
5. O cron roda de hora em hora **de proposito**: e a promocao de pendentes que precisa ser
   frequente; o download e que e caro e fica preso ao guard de 20 h.
6. Produto inativo por decisao humana nao volta sozinho: a reativacao exige um registro
   `deactivated` anterior do coletor para aquela referencia.
