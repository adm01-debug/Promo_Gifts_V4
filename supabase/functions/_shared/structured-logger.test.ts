// supabase/functions/_shared/structured-logger.test.ts
// Guarda de PII: nenhum campo de log sai cru (e-mail, CPF, telefone, JWT, segredo).
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createStructuredLogger } from "./structured-logger.ts";

type Capture = { lines: string[]; restore: () => void };

function captureConsole(): Capture {
  const lines: string[] = [];
  const originals = { log: console.log, warn: console.warn, error: console.error };
  const push = (...args: unknown[]) => {
    lines.push(args.map((a) => String(a)).join(" "));
  };
  console.log = push as typeof console.log;
  console.warn = push as typeof console.warn;
  console.error = push as typeof console.error;
  return {
    lines,
    restore: () => {
      console.log = originals.log;
      console.warn = originals.warn;
      console.error = originals.error;
    },
  };
}

function onlyLine(capture: Capture): Record<string, unknown> {
  assertEquals(capture.lines.length, 1, "esperava exatamente uma linha de log");
  return JSON.parse(capture.lines[0]) as Record<string, unknown>;
}

function withLogger(fn: (log: ReturnType<typeof createStructuredLogger>, cap: Capture) => void): void {
  const cap = captureConsole();
  try {
    fn(createStructuredLogger({ fn: "test-fn", requestId: "req-1" }), cap);
  } finally {
    cap.restore();
  }
}

Deno.test("e-mail em campo de texto sai mascarado", () => {
  withLogger((log, cap) => {
    log.info("user_lookup", { detail: "falhou para dono@example.com" });
    const line = onlyLine(cap);
    assertEquals(line.detail, "falhou para [masked:email]");
  });
});

Deno.test("CPF e telefone saem mascarados", () => {
  withLogger((log, cap) => {
    log.warn("contato", { doc: "123.456.789-09", tel: "(11) 98888-7777" });
    const line = onlyLine(cap);
    assertEquals(line.doc, "[masked:cpf]");
    assertEquals(line.tel, "[masked:phone]");
  });
});

Deno.test("JWT e bearer em campo de texto saem mascarados", () => {
  withLogger((log, cap) => {
    log.error("upstream", {
      hint: "Bearer abcdefgh12345678 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefgh12345678",
    });
    const line = onlyLine(cap);
    const hint = String(line.hint);
    assert(!hint.includes("abcdefgh12345678"), "bearer cru vazou");
    assert(!hint.includes("eyJhbGciOiJIUzI1NiJ9"), "jwt cru vazou");
    assert(hint.includes("[masked"), "nada foi mascarado");
  });
});

Deno.test("chave sensivel vira [redacted] mesmo com valor curto", () => {
  withLogger((log, cap) => {
    log.info("auth", { token: "abc", authorization: "xyz", apikey: "k1" });
    const line = onlyLine(cap);
    assertEquals(line.token, "[redacted]");
    assertEquals(line.authorization, "[redacted]");
    assertEquals(line.apikey, "[redacted]");
  });
});

Deno.test("err serializa com mensagem mascarada e mantem name/code", () => {
  withLogger((log, cap) => {
    const err = Object.assign(new Error("falha ao enviar para dono@example.com"), { code: "E_SEND" });
    log.error("send_failed", { err });
    const line = onlyLine(cap);
    const safe = line.err as Record<string, unknown>;
    assertEquals(safe.name, "Error");
    assertEquals(safe.code, "E_SEND");
    assertEquals(safe.message, "falha ao enviar para [masked:email]");
  });
});

Deno.test("numeros e booleanos passam intactos e o envelope continua igual", () => {
  withLogger((log, cap) => {
    log.info("ok", { rows: 42, cached: true, nada: null });
    const line = onlyLine(cap);
    assertEquals(line.level, "info");
    assertEquals(line.fn, "test-fn");
    assertEquals(line.request_id, "req-1");
    assertEquals(line.event, "ok");
    assertEquals(line.rows, 42);
    assertEquals(line.cached, true);
    assertEquals(line.nada, null);
    assert(typeof line.elapsed_ms === "number");
  });
});

Deno.test("objeto aninhado e mascarado campo a campo", () => {
  withLogger((log, cap) => {
    log.info("nested", { ctx: { email: "dono@example.com", token: "segredo", n: 3 } });
    const line = onlyLine(cap);
    const ctx = line.ctx as Record<string, unknown>;
    assertEquals(ctx.email, "[masked:email]");
    assertEquals(ctx.token, "[redacted]");
    assertEquals(ctx.n, 3);
  });
});

Deno.test("objeto profundo demais vira placeholder em vez de sair cru", () => {
  withLogger((log, cap) => {
    const deep = { a: { b: { c: { d: "dono@example.com" } } } };
    log.info("deep", { deep });
    const line = onlyLine(cap);
    assert(!JSON.stringify(line).includes("dono@example.com"), "PII em objeto profundo vazou");
    assert(JSON.stringify(line).includes("[objeto:profundo]"));
  });
});

Deno.test("campos base do logger tambem sao mascarados", () => {
  const cap = captureConsole();
  try {
    const log = createStructuredLogger({
      fn: "test-fn",
      requestId: "req-1",
      req: new Request("https://exemplo.test/edge?token=segredo123"),
      base: { user_email: "dono@example.com" },
    });
    log.info("start");
    const line = onlyLine(cap);
    assertEquals(line.user_email, "[masked:email]");
    assertEquals(line.path, "/edge");
  } finally {
    cap.restore();
  }
});

Deno.test("respond mantem request_id no header e loga request_end mascarado", async () => {
  const cap = captureConsole();
  try {
    const log = createStructuredLogger({ fn: "test-fn", requestId: "req-9" });
    const res = log.respond(
      new Response(JSON.stringify({ erro: "dono@example.com" }), { status: 500 }),
    );
    assertEquals(res.headers.get("x-request-id") ?? res.headers.get("X-Request-Id"), "req-9");
    const line = onlyLine(cap);
    assertEquals(line.event, "request_end");
    assertEquals(line.level, "error");
    assertEquals(line.status, 500);
    await res.body?.cancel();
  } finally {
    cap.restore();
  }
});
