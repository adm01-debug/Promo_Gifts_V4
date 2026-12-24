/**
 * Item 363 do catalogo de auditoria: relatorio agendado era marcado como
 * enviado mesmo quando o e-mail nao saia (sem RESEND_API_KEY o handler so
 * logava "skipped" e seguia para `last_sent_at`/`status: "sent"`).
 *
 * Guarda de regressao estrutural: o handler nao e importavel pelo vitest
 * (depende de `npm:` specifiers do Deno), entao o contrato e verificado no
 * proprio fonte.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ARQUIVO = join(
  process.cwd(),
  "supabase",
  "functions",
  "send-scheduled-reports",
  "index.ts",
);

describe("send-scheduled-reports: nao marca como enviado sem provider", () => {
  const src = readFileSync(ARQUIVO, "utf8");

  it("lanca erro quando o provider de e-mail nao esta configurado", () => {
    expect(src).toMatch(/Email provider not configured[\s\S]{0,80}report not sent/);
    const semThrow = /provider not configured[\s\S]{0,120}?report send skipped/;
    expect(src, "voltou a pular o envio e marcar como enviado").not.toMatch(semThrow);
  });

  it("so atualiza last_sent_at depois do envio bem-sucedido", () => {
    const posEnvio = src.indexOf("await sendEmailViaResend(");
    const posUpdate = src.indexOf("last_sent_at");
    expect(posEnvio).toBeGreaterThan(-1);
    expect(posUpdate).toBeGreaterThan(posEnvio);
  });
});
