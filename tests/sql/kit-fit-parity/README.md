# kit-fit-parity — regra canônica de encaixe (TS × SQL)

Prova que o servidor e o editor aplicam **a mesma** regra de encaixe do Kit Builder:

| regra | origem |
|---|---|
| capacidade útil = volume interno da caixa × `0.75` | `src/lib/kit-builder/volume-calculator.ts` (`PACKING_EFFICIENCY`) |
| o item precisa caber nas dimensões internas em alguma orientação (dims ordenadas) | `canFitInSpace` / `checkItemFits` (`volume-calculator.ts`) |
| sem dimensões confirmadas → não bloqueia (`fits = NULL` no SQL, `confidence: 'unknown'` no TS) | idem |

Consumidores alinhados: editor (`checkItemFits`), orçamento no front (`useKitFitsValidation`,
que lê `packaging_volume` da RPC) e orçamento no servidor (`create_kit_quote_transactional`).

## Rodar

```bash
python3 tests/sql/kit-fit-parity/run-tests.py
```

Container `postgres:17.6` próprio, `--network none`, SQL só via `docker exec`; nunca usa
`DATABASE_URL`, credencial Supabase ou host externo. Fora de CI sem docker o script sai em
`static-pass` (nada é verificado); `REQUIRE_LIVE=1` torna a verificação obrigatória.

Ordem aplicada: `fixture.sql` (superfície mínima de `products`/`product_kit_components`) →
última migration do repositório que redefine `public.fn_check_item_fits` → `assert.sql`.

## Cenários (espelhados em `src/lib/kit-builder/__tests__/volume-calculator.parity.test.ts`)

| caso | caixa 20×20×20 (capacidade útil 6 L) | esperado |
|---|---|---|
| 10×10×10 (1 L) | cabe em volume e dimensão | `fits = true` |
| 18×18×18 (5,832 L) | cabe em volume e dimensão | `fits = true` |
| 30×2×2 (0,12 L) | volume cabe, 30 cm não entra em 20 cm | `fits = false` (orientação) |
| 20×20×20 (8 L) | dimensão ok, volume cheio passa de 6 L | `fits = false` (0,75) |
| 5,5 L já usados + 1 L | estoura a capacidade útil | `fits = false`, `available_volume = 0,50` |
| produto sem dimensões | sem dados | `fits = NULL` |
| caixa sem dimensões internas | sem dados | `fits = NULL` |

Mudou `PACKING_EFFICIENCY` ou a checagem de orientação em um lado? Atualize o outro e os dois
arquivos de cenário na mesma PR — é exatamente a divergência que este harness impede.
