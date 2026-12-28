import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ipGeoUrl, parseIpGeo } from "./ip-geo.ts";

Deno.test("a consulta de localização é sempre por HTTPS", () => {
  assert(ipGeoUrl("2001:db8::1").startsWith("https://"));
});

Deno.test("resposta de erro ou sem país não vira localização", () => {
  assertEquals(parseIpGeo({ error: true, reason: "RateLimited" }, "203.0.113.9"), null);
  assertEquals(parseIpGeo({ city: "Campinas" }, "203.0.113.9"), null);
  assertEquals(parseIpGeo(null, "203.0.113.9"), null);
});

Deno.test("lê país, cidade e estado", () => {
  assertEquals(
    parseIpGeo({ city: "Campinas", region: "São Paulo", country_code: "BR" }, "203.0.113.9"),
    { ip: "203.0.113.9", city: "Campinas", region: "São Paulo", country: "BR", org: "" },
  );
});
