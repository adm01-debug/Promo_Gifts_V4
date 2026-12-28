import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildSupplierMaps,
  dedupeBySku,
  errorText,
  featuredColumns,
  groupByColumns,
  resolveSupplierId,
} from "./product-webhook-rules.ts";

const XBZ = "aaaaaaaa-0000-4000-8000-000000000001";
const SPOT = "aaaaaaaa-0000-4000-8000-000000000002";
const maps = buildSupplierMaps([
  { id: XBZ, name: "XBZ Brindes", code: "XBZ" },
  { id: SPOT, name: "Spot | Stricker", code: "SPOT" },
]);

Deno.test("fornecedor por UUID existente, código ou nome, sem ligar para maiúscula e espaço", () => {
  assertEquals(resolveSupplierId({ supplier_id: XBZ.toUpperCase() }, maps), XBZ);
  assertEquals(resolveSupplierId({ supplier_id: " xbz " }, maps), XBZ);
  assertEquals(resolveSupplierId({ supplier_name: "spot |  stricker" }, maps), SPOT);
  assertEquals(resolveSupplierId({ supplier_id: "desconhecido", supplier_name: "XBZ Brindes" }, maps), XBZ);
});

Deno.test("fornecedor inexistente ou ambíguo não resolve", () => {
  assertEquals(resolveSupplierId({ supplier_id: "bbbbbbbb-0000-4000-8000-000000000009" }, maps), null);
  assertEquals(resolveSupplierId({}, maps), null);
  const ambiguous = buildSupplierMaps([
    { id: XBZ, name: "A", code: "ABC" },
    { id: SPOT, name: "abc", code: "abc" },
  ]);
  assertEquals(resolveSupplierId({ supplier_id: "abc" }, ambiguous), null);
});

Deno.test("destaque: sem decisão não manda coluna; ligar exige data de fim", () => {
  assertEquals(featuredColumns({}), {});
  assertEquals(featuredColumns({ featured: true }), {});
  assertEquals(featuredColumns({ featured: false }), { is_featured: false, is_featured_expires_at: null });
  assertEquals(featuredColumns({ featured: true, featured_expires_at: "2027-01-31T00:00:00Z" }), {
    is_featured: true,
    is_featured_expires_at: "2027-01-31T00:00:00Z",
  });
  assertEquals(featuredColumns({ featured: true, featured_expires_at: null }), {
    is_featured: false,
    is_featured_expires_at: null,
  });
});

Deno.test("sku repetido: vale a última que dá para gravar", () => {
  const items = [{ sku: "A", ok: true, n: 1 }, { sku: "B", ok: true, n: 2 }, { sku: "A", ok: true, n: 3 }, { sku: "A", ok: false, n: 4 }];
  const { indexes, discarded } = dedupeBySku(items, (item) => item.ok);
  assertEquals(indexes.map((i) => items[i].n), [2, 3]);
  assertEquals(discarded, 2);
  assertEquals(dedupeBySku([{ sku: "A" }, { sku: "A" }], () => false).indexes, [1]);
});

Deno.test("linhas com colunas diferentes não vão no mesmo lote", () => {
  const groups = groupByColumns([{ sku: "A", x: 1 }, { sku: "B" }, { x: 2, sku: "C" }, { sku: "D", x: undefined }]);
  assertEquals(groups.map((g) => g.map((r) => r.sku)), [["A", "C"], ["B", "D"]]);
});

Deno.test("erro do banco, que é objeto simples, não vira 'Unknown error'", () => {
  assertEquals(errorText({ message: "duplicate key", code: "23505" }), "duplicate key");
  assertEquals(errorText(new Error("x")), "x");
  assertEquals(errorText(null), "Unknown error");
});
