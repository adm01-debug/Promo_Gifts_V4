# Storage — Política Oficial de Buckets Públicos

**Última atualização**: 2026-12-27 (conferido em `storage.buckets`: nenhum bucket público)
**Owner**: Joaquim + Tech Lead
**Aplicável a**: project Supabase `doufsxqlfjyuvxuezpln` (Promo_Gifts)

## Estado atual

| Bucket | Público? | Conteúdo | Uso pretendido |
|---|---|---|---|
| `recibos-entrega` | ❌ privado | recibos assinados de entrega (PII) | leitura por authenticated; compartilhamento externo via signed URL |
| `scripts` | ❌ privado | `worker.sh` (legado) | nenhum uso ativo conhecido; candidato a remoção |
| `mockup-art-files` | ❌ privado | arquivos de arte de mockup | uploads do app, leitura por authenticated |
| `personalization-images` | ❌ privado | imagens de personalização | idem |
| `product-videos` | ❌ privado | vídeos de produto | idem |
| `quarantine` | ❌ privado | quarentena de uploads sob análise | apenas admin |
| `supplier-logos` | ❌ privado | logos de fornecedores | leitura por authenticated |
| `component-media` | ❌ privado | mídia de componentes de kit | uploads e leitura por authenticated |
| `art-files` | ❌ privado | PDFs de proposta (`quotes/{quoteId}/…`) e artes anexas | URL assinada de 7 dias (`QUOTE_PDF_SIGNED_URL_TTL_SECONDS`) |
| `mockup-assets` | ❌ privado (L131) | logos, mockups e layouts do módulo Mockup, em `{uid}/…` | dono lê/grava/exclui a pasta dele; supervisor+ lê todas; URL assinada de 7 dias |
| `avatars` | ❌ privado | foto de perfil de usuário | URL assinada (`src/hooks/storage/useSignedAvatarUrl.ts`) |
| `tarefas-anexos` | ❌ privado | anexos de tarefas | — |

**Não há bucket público.**

### `mockup-assets` — por que deixou de ser público (L131)

O banco **não guarda URL**: `generated_mockups.mockup_url/thumbnail_url/layout_url/logo_url` e
`mockup_drafts` guardam o **caminho** (`{uid}/logos/…`, `{uid}/mockup-layouts/…`). A leitura
assina em lote (`signMockupAssetPaths`) e a escrita extrai o caminho
(`extractMockupStoragePath`) — ambos em `src/lib/mockup-storage.ts`, que aceitam também as
URLs públicas antigas, então registro legado continua abrindo.

`getPublicUrl` neste bucket não pode voltar: `src/tests` e o teste de
`src/lib/__tests__/mockup-storage.test.ts` quebrariam, e o link vazaria para quem não tem sessão.


## Política

### Regra geral: bucket privado é o default

Nenhum bucket deve ser marcado como `public=true` sem:

1. Justificativa documentada **neste arquivo** (linha na tabela "Estado atual" e seção "Buckets públicos justificados" abaixo)
2. Confirmação de que o conteúdo armazenado N**Ã**O contém:
   - PII (nomes, emails, telefones, endereços, CPF, CNPJ, fotos de pessoas identificáveis)
   - Dados comerciais sensíveis (preços não-públicos, contratos, propostas)
   - Credenciais ou tokens
   - Conteúdo regulamentado por LGPD
3. Aprovação registrada em PR pelo Tech Lead + Sponsor

### Como compartilhar arquivos externamente sem bucket público

Use **signed URLs** (URLs temporárias assinadas pelo SDK Supabase). Exemplo:

```typescript
const { data, error } = await supabase.storage
  .from('recibos-entrega')
  .createSignedUrl('caminho/do/recibo.pdf', 3600); // 1 hora
// data.signedUrl pode ser enviado por email/WhatsApp ao destinatário
```

**Vantagens**: link expira automaticamente, não exposto via crawler, auditável por log de geração de URL.

### Buckets públicos justificados

Nenhum hoje.

### Legado: URLs públicas gravadas antes do L131

`quote_items.mockup_urls` / `artwork_urls` e linhas antigas de `generated_mockups` podem conter
URL pública de `mockup-assets`. Medição em produção (08/12/2026): **1 linha** com URL pública
(o restante já estava em `data:` ou caminho), e `quote_items` sem nenhuma URL `http`. Por isso o
backfill em lote não foi necessário: `extractMockupStoragePath` lê tanto a URL pública quanto o
caminho, e a URL antiga deixa de abrir assim que o bucket fica privado — a linha é reprojetada
para URL assinada na primeira leitura.

Quando algum bucket precisar ser público (ex: assets de marketing servidos sem autenticação), adicionar uma seção aqui no formato:

```
#### nome-do-bucket

- **Justificativa**: [por que precisa ser público]
- **Conteúdo permitido**: [tipos de arquivo aceitos]
- **Conteúdo proibido**: [explícito sobre o que NÃO pode entrar]
- **Aprovado em**: [PR ou data]
- **Revisado em**: [data da última revisão; cadência semestral]
```

## Mudanças aplicadas em 2026-05-12 (T23 da Fase 2 do redeploy)

### Bucket `recibos-entrega`

- **Antes**: `public=true`, criado em 2026-05-12 16:36 UTC (mesmo dia da Fase 2)
- **Conteúdo**: 0 objetos (não chegou a receber upload em produção)
- **Motivo de fechar**: recibos contêm dados de destinatário (PII) — bucket público violaria LGPD
- **Depois**: `public=false`, policy `recibos_public_read` removida (SELECT a `public`), e policy `recibos_authenticated_read` (SELECT para `authenticated`) criada depois
- **Recomendação para o frontend**: usar signed URLs ao gerar links de visualização de recibos para clientes externos

### Bucket `scripts`

- **Antes**: `public=true`, criado em 2026-02-25
- **Conteúdo**: 1 objeto — `worker.sh` (3.6 KB) de fev/2026
- **Motivo de fechar**: bucket público sem MIME restriction é vetor de upload malicioso; arquivo é legado de algum Cloudflare worker antigo
- **Depois**: `public=false`
- **Próximo passo recomendado**: confirmar se `worker.sh` ainda é referenciado em algum cron/worker; se não for, mover para repositório de IaC ou deletar

## Policy de `recibos-entrega`

`recibos_authenticated_read`, `_write` e `_update` existem em `storage.objects` (conferido em 27/12/2026).

## Procedimento para revisar/alterar este documento

1. Detectar bucket público novo via query:

   ```sql
   SELECT id, name, created_at FROM storage.buckets WHERE public=true;
   ```

2. Avaliar conteúdo e propósito
3. Se justificável: PR adicionando seção em "Buckets públicos justificados"
4. Se não justificável: PR + comando `UPDATE storage.buckets SET public=false WHERE id='...'`
5. Adicionar bucket à tabela "Estado atual" acima
6. Cadência de revisão: a cada 6 meses, validar que nenhum bucket virou público sem PR

## Referências

- Documento de execução da Fase 2: `docs/redeploy/REDEPLOY-FASE2-EXECUTION-LOG.md`
- Plano holístico do redeploy: `RECOVERY_PLAN.md`
- Auditoria 2026-05-07: `AUDITORIA_2026-05-07.md`
