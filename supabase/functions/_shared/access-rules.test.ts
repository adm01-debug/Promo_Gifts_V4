import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { countryAllowed, ipAllowed, ipMatches, parseGeoBlocking } from "./access-rules.ts";

Deno.test("IP igual passa; diferente não", () => {
  assertEquals(ipMatches("203.0.113.9", "203.0.113.9"), true);
  assertEquals(ipMatches("203.0.113.9", "203.0.113.90"), false);
  assertEquals(ipMatches("2804:14C::1", "2804:14c::1"), true);
});

Deno.test("faixa CIDR vale para qualquer tamanho, não só /24 e /16", () => {
  assertEquals(ipMatches("203.0.113.0/24", "203.0.113.200"), true);
  assertEquals(ipMatches("203.0.113.0/24", "203.0.114.1"), false);
  assertEquals(ipMatches("203.0.113.128/25", "203.0.113.127"), false);
  assertEquals(ipMatches("203.0.113.128/25", "203.0.113.129"), true);
  assertEquals(ipMatches("10.0.0.0/8", "10.200.1.1"), true);
  assertEquals(ipMatches("203.0.113.9/32", "203.0.113.9"), true);
});

Deno.test("entrada malformada nunca libera", () => {
  for (const entry of ["", "/24", "203.0.113.0/", "203.0.113.0/99", "203.0.113/24", "x/8", "999.1.1.1/8"]) {
    assertEquals(ipMatches(entry, "203.0.113.9"), false, entry);
  }
  assertEquals(ipMatches("203.0.113.0/24", "unknown"), false);
});

Deno.test("lista vazia é sem restrição; com lista, IP desconhecido não entra", () => {
  assertEquals(ipAllowed([], "unknown"), true);
  assertEquals(ipAllowed(["203.0.113.9"], "unknown"), false);
  assertEquals(ipAllowed(["198.51.100.1", "203.0.113.0/24"], "203.0.113.9"), true);
});

Deno.test("país: desligado ou lista vazia não bloqueia", () => {
  const on = parseGeoBlocking({ enabled: true, mode: "whitelist" });
  assertEquals(countryAllowed(parseGeoBlocking(null), ["BR"], "US"), true);
  assertEquals(countryAllowed(parseGeoBlocking({ enabled: "true" }), ["BR"], "US"), true);
  assertEquals(countryAllowed(on, [], "US"), true);
});

Deno.test("país: whitelist só deixa os listados; blacklist barra os listados", () => {
  const white = parseGeoBlocking({ enabled: true, mode: "whitelist" });
  const black = parseGeoBlocking({ enabled: true, mode: "blacklist" });
  assertEquals(countryAllowed(white, ["BR", "PT"], "br"), true);
  assertEquals(countryAllowed(white, ["BR", "PT"], "US"), false);
  assertEquals(countryAllowed(black, ["RU"], "RU"), false);
  assertEquals(countryAllowed(black, ["RU"], "BR"), true);
});
