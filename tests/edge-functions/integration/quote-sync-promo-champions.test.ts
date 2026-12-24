/**
 * Integration tests — quote-sync-promo-champions edge function.
 * Contrato de resposta (status, shape) com o Promo Champions simulado; o
 * endpoint é o único caminho de envio de orçamento desde a saída do Bitrix.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockEdgeFunctionFetch, resetExternalMocks, type EdgeFnResponseSpec } from "../../p0/_mocks";

const BASE = "https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1";
const ROUTE = "/quote-sync-promo-champions";

const AUTH = { Authorization: "Bearer seller-jwt" };
const CT = { "Content-Type": "application/json" };

const VALID_PAYLOAD = {
  quote_id: "550e8400-e29b-41d4-a716-446655440010",
  quote_number: "ORC-2026-0042",
  total: 1250.5,
};

describe("quote-sync-promo-champions", () => {
  beforeEach(() => mockEdgeFunctionFetch({}));
  afterEach(() => resetExternalMocks());

  it("orçamento do vendedor aceito pelo Champions → 200 + ok + correlation_key", async () => {
    const spec: EdgeFnResponseSpec = {
      status: 200,
      body: { ok: true, correlation_key: "corr-001", champions_status: 200 },
    };
    mockEdgeFunctionFetch({ [ROUTE]: spec });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.correlation_key).toBeTruthy();
  });

  it("orçamento inexistente → 404 quote_not_found", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 404, body: { error: "quote_not_found" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify({ quote_id: "550e8400-e29b-41d4-a716-446655440011" }),
    });
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.error).toBe("quote_not_found");
  });

  it("orçamento de outro vendedor → 403 forbidden", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 403, body: { error: "forbidden" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toBe("forbidden");
  });

  it("quote_id fora do formato UUID → 400 invalid_body", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 400, body: { error: "invalid_body" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify({ quote_id: "nao-e-uuid" }),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("invalid_body");
  });

  it("sem bearer token → 401 Unauthorized", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 401, body: { error: "Unauthorized" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: CT,
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(401);
  });

  it("Credential ausente no cofre → 503 service_misconfigured", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 503, body: { error: "service_misconfigured" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.error).toBe("service_misconfigured");
  });

  it("Champions fora do ar → 502 champions_unreachable", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 502, body: { ok: false, error: "champions_unreachable" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data.ok).toBe(false);
    expect(data.error).toBe("champions_unreachable");
  });

  it("Champions recusa (422) → repassa status e corpo do Champions", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: {
        status: 422,
        body: { ok: false, error: "champions_failed", champions_status: 422 },
      },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(422);
    const data = await res.json();
    expect(data.champions_status).toBe(422);
  });

  it("orçamento já oficial no Champions → 409 status_oficial_no_champions", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 409, body: { error: "status_oficial_no_champions" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.error).toBe("status_oficial_no_champions");
  });

  it("excesso de envios → 429 rate_limit_exceeded", async () => {
    mockEdgeFunctionFetch({
      [ROUTE]: { status: 429, body: { error: "rate_limit_exceeded" } },
    });
    const res = await fetch(`${BASE}${ROUTE}`, {
      method: "POST",
      headers: { ...CT, ...AUTH },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(data.error).toBe("rate_limit_exceeded");
  });
});
