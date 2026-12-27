# 📡 Documentação de APIs - Gifts Store

> **Conferido em 27/12/2026.** Contrato das edges públicas: [`openapi/edges-publicas.yaml`](openapi/edges-publicas.yaml). Lista completa e categoria de acesso: [`supabase/functions/README.md`](../supabase/functions/README.md). Os schemas de banco abaixo são um resumo antigo; o real está em `src/integrations/supabase/types.ts`.

## Edge Functions

### 1. **ai-recommendations**
Gera recomendações personalizadas de produtos usando IA.

**Endpoint:** `https://[project].supabase.co/functions/v1/ai-recommendations`

**Método:** POST

**Body:**
```json
{
  "userId": "uuid",
  "context": "quote" | "product",
  "limit": 10
}
```

**Response:**
```json
{
  "recommendations": [
    {
      "productId": "uuid",
      "score": 0.95,
      "reason": "Baseado em compras anteriores"
    }
  ]
}
```

---

### 3. **expert-chat**
Chatbot especialista em brindes.

**Endpoint:** `https://[project].supabase.co/functions/v1/expert-chat`

**Método:** POST

**Body:**
```json
{
  "message": "string",
  "conversationId": "uuid",
  "context": {}
}
```

---

## Matriz padronizada de status por endpoint

> Referência para testes de contrato das Edge Functions principais.

| Endpoint | Sucesso | Validação | Auth | Não encontrado | Conflito | Erro interno |
|---|---:|---:|---:|---:|---:|---:|
| `ai-recommendations` | 200 | 400/422 | 401/403 | 404 | 409 | 500 |
| `expert-chat` | 200 | 400/422 | 401/403 | 404 | 409 | 500 |

### Regras de aplicação

- **Sucesso (2xx):** processamento concluído.
- **Validação (400/422):** payload ausente, inválido ou semanticamente inconsistente.
- **Auth (401/403):** token ausente/inválido ou sem role/permissão exigida.
- **Não encontrado (404):** recurso/token/identificador não localizado.
- **Conflito (409):** idempotência, duplicidade ou estado concorrente incompatível.
- **Erro interno (500):** falha não tratada no servidor.

---

## Schemas de Banco

### Produtos (products)
```typescript
interface Product {
  id: string;
  name: string;
  sku: string;
  price: number;
  category: string;
  stock_quantity: number;
  image_url?: string;
  description?: string;
  created_at: string;
  updated_at: string;
}
```

### Orçamentos (quotes)
```typescript
interface Quote {
  id: string;
  quote_number: string;
  client_id: string;
  sales_rep_id: string;
  status: 'draft' | 'sent' | 'approved' | 'rejected';
  total_amount: number;
  valid_until: string;
  notes?: string;
  tags?: string[];
  version?: number;
  parent_quote_id?: string;
  created_at: string;
  updated_at: string;
}
```

### Itens de Orçamento (quote_items)
```typescript
interface QuoteItem {
  id: string;
  quote_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}
```

---

## Hooks e validações

Os hooks ficam em `src/hooks/` (ex.: `useQuotes` em `src/hooks/quotes/useQuotes.ts`, `useProducts` em
`src/hooks/products/useProducts.ts`) e os schemas Zod em `src/lib/validations/`. A assinatura certa é a do código.

---

## Rate Limiting

Não há limite global por IP nem um limite único por função. Cada edge function que limita declara o próprio valor
no código (`supabase/functions/<nome>/index.ts`), usando os utilitários de `supabase/functions/_shared/`.

---

## Autenticação

Todas as requisições requerem header:
```
Authorization: Bearer <jwt_token>
```

Token obtido via:
```typescript
const { data: { session } } = await supabase.auth.getSession();
const token = session?.access_token;
```

---

## Códigos de Erro

| Código | Descrição |
|--------|-----------|
| 400 | Bad Request - Validação falhou |
| 401 | Unauthorized - Token inválido |
| 403 | Forbidden - Sem permissão |
| 404 | Not Found - Recurso não encontrado |
| 429 | Too Many Requests - Rate limit |
| 500 | Internal Server Error |

---

**Última Atualização:** 28/12/2025
