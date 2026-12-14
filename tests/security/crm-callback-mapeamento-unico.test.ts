import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const EDGE = (name: string) =>
  readFileSync(resolve(process.cwd(), "supabase/functions", name, "index.ts"), "utf8");

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:'"`])\/\/[^\n]*/g, "$1");

/**
 * Item 29 do catalogo (orcamentos-quotes): o reprocessamento de callback do CRM
 * tinha uma copia propria do mapeamento (`buildQuoteUpdates`) que divergia da
 * SSOT `fn_apply_crm_callback` (por exemplo em `sent_at`). O reprocess agora
 * chama a mesma RPC da entrada normal.
 */
describe("crm callback: mapeamento unico (fn_apply_crm_callback)", () => {
  it("crm-callback-reprocess aplica via RPC em vez de update direto em quotes", () => {
    const src = stripComments(EDGE("crm-callback-reprocess"));
    expect(src).toContain('rpc("fn_apply_crm_callback"');
    expect(src).not.toContain('from("quotes")');
    expect(src).not.toContain("buildQuoteUpdates");
  });

  it("receive-crm-callback continua usando a mesma RPC", () => {
    const src = stripComments(EDGE("receive-crm-callback"));
    expect(src).toContain('rpc("fn_apply_crm_callback"');
  });

  it("a RPC recebe todos os parametros do evento", () => {
    const src = EDGE("crm-callback-reprocess");
    for (const param of [
      "p_quote_id",
      "p_event_type",
      "p_occurred_at",
      "p_approved_by",
      "p_rejection_reason",
      "p_order_id",
      "p_order_number",
    ]) {
      expect(src).toContain(`${param}:`);
    }
  });
});
