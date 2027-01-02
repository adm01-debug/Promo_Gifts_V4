// Testes do ponto único de erro das Edge Functions (E159).
// Rodar: deno test --allow-env supabase/functions/_shared/error-reporter.test.ts
import { assert, assertEquals, assertStringIncludes, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  mascararTextoEdge,
  mascararValorEdge,
  montarEventoEdge,
  reportEdgeError,
  resolveEdgeSentryDsn,
  setEdgeErrorTransportForTests,
  semQueryStringEdge,
  __ultimoEnvio,
} from "./error-reporter.ts";

const FICTICIOS = ["teste.e159@example.com", "111.111.111-11", "(00) 00000-0000"];
const DSN_FALSO = "https://chavefake123@o4511422295179264.ingest.de.sentry.io/4512662279684176";

function semDadosPessoais(texto: string): void {
  for (const d of FICTICIOS) {
    assert(!texto.includes(d), `dado fictício vazou: ${d}`);
  }
  for (const resto of ["teste.e159@", "11111111111", "111.111.111", "00000-0000"]) {
    assert(!texto.includes(resto), `pedaço de dado vazou: ${resto}`);
  }
}

Deno.test("texto livre: e-mail, CPF e telefone mascarados; resto da frase legível", () => {
  const saida = mascararTextoEdge("Falha ao salvar teste.e159@example.com, CPF 111.111.111-11, tel (00) 00000-0000");
  semDadosPessoais(saida);
  assertStringIncludes(saida, "Falha ao salvar");
  assertStringIncludes(saida, "[email]");
  assertStringIncludes(saida, "[cpf]");
  assertStringIncludes(saida, "[telefone]");
});

Deno.test("limites: CPF e telefone com e sem pontuação, +55 colado, objeto aninhado e texto longo", () => {
  for (const t of ["11111111111", "111.111.111-11", "00000000000", "(00) 00000-0000", "00 00000-0000", "+5500000000000"]) {
    const s = mascararTextoEdge(`valor ${t} fim`);
    assert(s.includes("[cpf]") || s.includes("[telefone]"), `não mascarou: ${t}`);
    assert(!/\d{8,}/.test(s.replace(/\[[a-z]+\]/g, "")), `sobrou dígito: ${t}`);
  }
  const longo = "x".repeat(5000) + " teste.e159@example.com " + "y".repeat(5000);
  semDadosPessoais(mascararTextoEdge(longo));
  assert(mascararTextoEdge(longo).startsWith("x".repeat(100)));

  const aninhado = { a: { b: { c: { d: { e: { f: { g: { h: "teste.e159@example.com" } } } } } } }, lista: ["111.111.111-11", { t: "(00) 00000-0000" }] };
  const saida = JSON.stringify(mascararValorEdge(aninhado));
  semDadosPessoais(saida);
  assertStringIncludes(saida, "[cortado]");
});

Deno.test("erro de banco: Failing row contains não aparece; chave do Postgres também não", () => {
  const bruto = 'duplicate key value violates unique constraint "clientes_documento_key" DETAIL: Key (documento)=(111.111.111-11) already exists. Failing row contains (id, teste.e159@example.com, (00) 00000-0000).';
  const s = mascararTextoEdge(bruto);
  semDadosPessoais(s);
  assertStringIncludes(s, "Failing row contains ([valor])");
  assertStringIncludes(s, ")=([valor])");
});

Deno.test("token JWT, link público e arquivo do Storage mascarados", () => {
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop";
  const s = mascararTextoEdge(`Bearer ${jwt} https://app.exemplo/r/abc123 https://x.supabase.co/storage/v1/object/public/docs/maria-silva.pdf`);
  assert(!s.includes(jwt));
  assert(!s.includes("abc123"));
  assert(!s.includes("maria-silva"));
  assertStringIncludes(s, "[token]");
  assertStringIncludes(s, "/r/[codigo]");
  assertStringIncludes(s, "[arquivo]");
});

Deno.test("vazio: sem mensagem, nulo ou indefinido não quebra a barreira", () => {
  for (const v of [undefined, null, "", new Error(""), {}, { message: undefined }]) {
    const ev = montarEventoEdge({ fn: "fn-x", event: "ev", err: v }, "abc");
    assert(typeof ev.message === "string" && (ev.message as string).length > 0);
    assert((ev.exception as { values: Array<{ value: string }> }).values[0].value.length > 0);
  }
});

Deno.test("evento: fonte é a edge (fn, event, path sem query string), sem DSN e sem dado fictício", () => {
  const err = new Error("Falha ao salvar teste.e159@example.com, CPF 111.111.111-11, tel (00) 00000-0000");
  const ev = montarEventoEdge(
    { fn: "validate-access", event: "request_failed", requestId: "rid-1", method: "post", path: "/functions/v1/validate-access?nome=teste.e159@example.com", err, extra: { dete: "111.111.111-11", msg: "teste.e159@example.com" } },
    "e1",
  );
  const texto = JSON.stringify(ev);
  semDadosPessoais(texto);
  assert(!texto.includes(DSN_FALSO));
  assertEquals(ev.logger, "promo-edge");
  assertEquals(ev.environment, "edge");
  assertEquals(ev.level, "error");
  assertEquals((ev.tags as Record<string, string>).fn, "validate-access");
  assertEquals((ev.extra as Record<string, unknown>).path, "/functions/v1/validate-access");
  assertEquals((ev.extra as Record<string, unknown>).request_id, "rid-1");
  assertStringIncludes(texto, "Falha ao salvar");
});

Deno.test("sem DSN: não envia nada e não lança", async () => {
  let chamou = 0;
  setEdgeErrorTransportForTests((async () => { chamou++; return new Response("no", { status: 500 }); }) as typeof fetch);
  const r1 = await reportEdgeError({ fn: "f", err: new Error("x") }, () => undefined);
  const r2 = await reportEdgeError({ fn: "f", err: new Error("x") }, (n) => (n === "SENTRY_DSN_SERVER" ? "formato-invalido" : undefined));
  assertEquals(r1, null);
  assertEquals(r2, null);
  assertEquals(chamou, 0);
  assertEquals(resolveEdgeSentryDsn((n) => (n === "SENTRY_DSN_PROMO_GIFTS_V4" ? DSN_FALSO : undefined)), DSN_FALSO);
});

Deno.test("com DSN: envia um envelope ao mesmo projeto da tela, todo texto mascarado, DSN fora do corpo", async () => {
  let url = "";
  let corpo = "";
  let headers: Headers | undefined;
  setEdgeErrorTransportForTests((async (u: string | URL | Request, init?: RequestInit) => {
    url = String(u);
    corpo = String(init?.body ?? "");
    headers = new Headers(init?.headers);
    return new Response("{}", { status: 200 });
  }) as typeof fetch);
  const env = (n: string) => (n === "SENTRY_DSN_SERVER" ? DSN_FALSO : undefined);
  const err = new Error("teste.e159@example.com 111.111.111-11 (00) 00000-0000");
  const id = await reportEdgeError({ fn: "validate-access", event: "request_failed", err, extra: { doc: "teste.e159@example.com" } }, env);
  assert(id && id.length === 32, "deveria devolver event_id");
  assertEquals(__ultimoEnvio.eventId, id);
  assertEquals(url, "https://o4511422295179264.ingest.de.sentry.io/api/4512662279684176/envelope/");
  assertStringIncludes(headers!.get("Content-Type") ?? "", "application/x-sentry-envelope");
  assertStringIncludes(headers!.get("X-Sentry-Auth") ?? "", "sentry_key=chavefake123");
  const linhas = corpo.split("\n");
  assertEquals(linhas.length, 3);
  const evento = JSON.parse(linhas[2]);
  assertEquals(evento.event_id, id);
  assertEquals(evento.platform, "javascript");
  assertEquals(evento.tags.fn, "validate-access");
  semDadosPessoais(corpo.split("\n").slice(1).join("\n"));
  assert(!linhas[2].includes("chavefake123"), "chave pública não deve ir no corpo do item");
});

Deno.test("Sentry ou rede fora: não lança e devolve null", async () => {
  setEdgeErrorTransportForTests((async () => { throw new Error("network down"); }) as typeof fetch);
  const r = await reportEdgeError({ fn: "f", err: new Error("x") }, () => DSN_FALSO);
  assertEquals(r, null);
  setEdgeErrorTransportForTests((async () => new Response("rate", { status: 429 })) as typeof fetch);
  const id = await reportEdgeError({ fn: "f", err: new Error("x") }, () => DSN_FALSO);
  assert(id !== null, "429 não é exceção; o envio só foi recusado pelo Sentry");
  setEdgeErrorTransportForTests(null);
});

Deno.test("repetido e simultâneo: nenhum dado, sem mistura de contexto", async () => {
  const corpos: string[] = [];
  setEdgeErrorTransportForTests((async (_u: string | URL | Request, init?: RequestInit) => {
    corpos.push(String(init?.body ?? ""));
    await new Promise((r) => setTimeout(r, 5));
    return new Response("{}", { status: 200 });
  }) as typeof fetch);
  const env = () => DSN_FALSO;
  const a = new Error("erro A teste.e159@example.com");
  const b = new Error("erro B 111.111.111-11 (00) 00000-0000");
  const ids = await Promise.all([
    reportEdgeError({ fn: "fn-a", event: "ev", requestId: "req-a", err: a }, env),
    reportEdgeError({ fn: "fn-b", event: "ev", requestId: "req-b", err: b }, env),
    reportEdgeError({ fn: "fn-a", event: "ev", requestId: "req-a2", err: a }, env),
  ]);
  assertEquals(new Set(ids).size, 3, "event_ids distintos");
  for (const c of corpos) semDadosPessoais(c.split("\n").slice(1).join("\n"));
  const eventos = corpos.map((c) => JSON.parse(c.split("\n")[2]));
  const ea = eventos.find((e) => e.tags.fn === "fn-a" && e.extra.request_id === "req-a");
  const eb = eventos.find((e) => e.tags.fn === "fn-b");
  assert(ea && eb);
  assertStringIncludes(JSON.stringify(ea), "erro A");
  assert(!JSON.stringify(ea).includes("erro B"));
  assertStringIncludes(JSON.stringify(eb), "erro B");
  assert(!JSON.stringify(eb).includes("erro A"));
  setEdgeErrorTransportForTests(null);
});

Deno.test("sem permissão: token da requisição não entra no evento", () => {
  const token = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhbm9uIn0.zzzzzzzzzzzzzzzz";
  const ev = montarEventoEdge({ fn: "fn", event: "unauthorized", requestId: "r1", err: new Error(`JWT ${token} expirado`), extra: { auth: `Bearer ${token}` } }, "e2");
  assert(!JSON.stringify(ev).includes(token));
});

Deno.test("mesmas regras do lado da tela (paridade com sentryPrivacidade)", () => {
  // Saídas esperadas idênticas às de src/lib/sentryPrivacidade.ts (suíte
  // sentryPrivacidade cobre o lado da tela com estes mesmos casos).
  const casos: Array<[string, string[]]> = [
    ["Falha ao salvar teste.e159@example.com, CPF 111.111.111-11", ["Falha ao salvar", "[email]", "[cpf]"]],
    ["tel (00) 00000-0000", ["tel", "[telefone]"]],
    ["111.111.111-11", ["[cpf]"]],
    ["DETAIL: Key (documento)=(111.111.111-11) already exists.", ["DETAIL: Key (documento)=([valor]) already exists."]],
    ["Failing row contains (a, b, c).", ["Failing row contains ([valor])"]],
    ["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop", ["[token]"]],
  ];
  for (const [entrada, esperado] of casos) {
    const saida = mascararTextoEdge(entrada);
    for (const parte of esperado) assertStringIncludes(saida, parte);
    semDadosPessoais(saida);
  }
  assertEquals(semQueryStringEdge("https://a/b?x=1"), "https://a/b");
});