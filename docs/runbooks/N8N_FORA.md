# Runbook — n8n fora do ar

O n8n é legado em substituição: a saída definitiva é replicar o fluxo no banco ou em edge function, não remendar.

## O que para

- Ingestão de catálogo, preço, imagens e vídeos de fornecedores que ainda roda por workflow (XBZ, Só Marcas,
  Asia, SPOT).
- Automações de pedido e pagamento: `docs/integracoes/N8N-PEDIDO-PAGAMENTO.md`.

## O que continua

Os jobs do `pg_cron` seguem rodando, inclusive os de estoque (`spot-stock-*`, `xbz-stock-sync`, `asia-stock-sync`,
`sm-site-scrape*`). O site não depende do n8n para abrir.

## Diagnóstico (somente leitura)

```sql
SELECT s.name, max(r.stock_synced_at) AS estoque, max(r.updated_at) AS atualizado
FROM public.supplier_products_raw r JOIN public.suppliers s ON s.id = r.supplier_id
GROUP BY s.name ORDER BY s.name;
```

## Contenção

1. Restabelecer o n8n (VPS: mudança só com o dono).
2. Depois que voltar, conferir a última execução de cada workflow antes de disparar manualmente: o fornecedor
   tem limite de chamadas por dia.
3. Se um fornecedor ficar parado, avisar o comercial de que estoque e preço dele podem estar defasados. Não
   desativar produto por isso.
