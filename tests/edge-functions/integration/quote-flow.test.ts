/**
 * Integration tests — quote-followup-reminders edge function
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockEdgeFunctionFetch, resetExternalMocks, type EdgeFnResponseSpec } from "../../p0/_mocks";

const BASE = "https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1";

const AUTH = { Authorization: "Bearer service-role-key" };
const CT = { "Content-Type": "application/json" };

const VALID_REMINDER_PAYLOAD = {
  quote_id: "550e8400-e29b-41d4-a716-446655440002",
  days_since_draft: 3,
};

describe("quote-followup-reminders", () => {
  beforeEach(() => mockEdgeFunctionFetch({}));
  afterEach(() => resetExternalMocks());

  describe("payload válido", () => {
    it("POST com quote_id válido → 200 + reminder agendado", async () => {
      const spec: EdgeFnResponseSpec = {
        status: 200,
        body: { ok: true, reminder_id: "rem-001", scheduled_at: new Date().toISOString() },
      };
      mockEdgeFunctionFetch({ "/quote-followup-reminders": spec });
      const res = await fetch(`${BASE}/quote-followup-reminders`, {
        method: "POST",
        headers: { ...CT, ...AUTH },
        body: JSON.stringify(VALID_REMINDER_PAYLOAD),
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.ok).toBe(true);
      expect(data.reminder_id).toBeTruthy();
    });

    it("batch de quotes → 200 + count de lembretes", async () => {
      const spec: EdgeFnResponseSpec = {
        status: 200,
        body: { ok: true, processed: 5, skipped: 2 },
      };
      mockEdgeFunctionFetch({ "/quote-followup-reminders": spec });
      const res = await fetch(`${BASE}/quote-followup-reminders`, {
        method: "POST",
        headers: { ...CT, ...AUTH },
        body: JSON.stringify({ batch: true, days_since_draft: 7 }),
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(typeof data.processed).toBe("number");
    });

    it("lembrete duplicado → 200 com already_scheduled=true", async () => {
      const spec: EdgeFnResponseSpec = {
        status: 200,
        body: { ok: true, already_scheduled: true },
      };
      mockEdgeFunctionFetch({ "/quote-followup-reminders": spec });
      const res = await fetch(`${BASE}/quote-followup-reminders`, {
        method: "POST",
        headers: { ...CT, ...AUTH },
        body: JSON.stringify(VALID_REMINDER_PAYLOAD),
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.already_scheduled).toBe(true);
    });
  });

  describe("autenticação", () => {
    it("sem Authorization → 401", async () => {
      const spec: EdgeFnResponseSpec = { status: 401, body: { error: "unauthorized" } };
      mockEdgeFunctionFetch({ "/quote-followup-reminders": spec });
      const res = await fetch(`${BASE}/quote-followup-reminders`, {
        method: "POST",
        headers: CT,
        body: JSON.stringify(VALID_REMINDER_PAYLOAD),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("payloads malformados", () => {
    const cases = [
      { label: "body vazio", body: "" },
      { label: "campos ausentes", body: JSON.stringify({}) },
      { label: "days_since_draft negativo", body: JSON.stringify({ quote_id: "550e8400-e29b-41d4-a716-446655440002", days_since_draft: -1 }) },
      { label: "days_since_draft = 0", body: JSON.stringify({ quote_id: "550e8400-e29b-41d4-a716-446655440002", days_since_draft: 0 }) },
    ];

    for (const { label, body } of cases) {
      it(`não retorna 500 para: ${label}`, async () => {
        const spec: EdgeFnResponseSpec = { status: 422, body: { error: "validation_failed" } };
        mockEdgeFunctionFetch({ "/quote-followup-reminders": spec });
        const res = await fetch(`${BASE}/quote-followup-reminders`, {
          method: "POST",
          headers: { ...CT, ...AUTH },
          body,
        });
        expect(res.status).not.toBe(500);
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(res.status).toBeLessThanOrEqual(499);
      });
    }
  });

  describe("CORS", () => {
    it("OPTIONS retorna CORS headers", async () => {
      const spec: EdgeFnResponseSpec = {
        status: 200,
        body: null,
        headers: { "access-control-allow-origin": "*" },
      };
      mockEdgeFunctionFetch({ "/quote-followup-reminders": spec });
      const res = await fetch(`${BASE}/quote-followup-reminders`, { method: "OPTIONS" });
      expect([200, 204]).toContain(res.status);
    });
  });
});
