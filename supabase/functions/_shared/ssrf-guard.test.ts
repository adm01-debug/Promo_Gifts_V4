import { assertEquals } from "jsr:@std/assert@1";
import {
  assertSafeFetchTarget,
  isBlockedHostname,
  isBlockedIPv4,
  isBlockedIPv6,
} from "./ssrf-guard.ts";

const noDns = async () => ["93.184.216.34"];

Deno.test("isBlockedIPv4 - ranges privados/reservados", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.0.1",
                    "169.254.169.254", "0.0.0.0", "100.64.0.1", "224.0.0.1", "255.255.255.255"]) {
    assertEquals(isBlockedIPv4(ip), true, `${ip} deveria ser bloqueado`);
  }
  for (const ip of ["8.8.8.8", "93.184.216.34", "172.32.0.1", "11.0.0.1"]) {
    assertEquals(isBlockedIPv4(ip), false, `${ip} deveria passar`);
  }
});

Deno.test("isBlockedIPv6 - loopback e escopo local", () => {
  for (const ip of ["::1", "::", "fe80::1", "fc00::1", "fd12::3", "[::1]", "::ffff:127.0.0.1"]) {
    assertEquals(isBlockedIPv6(ip), true, `${ip} deveria ser bloqueado`);
  }
  assertEquals(isBlockedIPv6("2001:4860:4860::8888"), false);
});

Deno.test("isBlockedHostname - nomes internos", () => {
  for (const h of ["localhost", "api.localhost", "metadata.google.internal",
                   "redis.internal", "printer.local", "instance-data"]) {
    assertEquals(isBlockedHostname(h), true, `${h} deveria ser bloqueado`);
  }
  assertEquals(isBlockedHostname("n8n.minhaempresa.com.br"), false);
});

Deno.test("assertSafeFetchTarget - recusa loopback, metadata e IP privado", async () => {
  const casos = [
    "http://127.0.0.1/healthz",
    "http://localhost:5678/healthz",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/hook",
    "http://192.168.1.10/webhook",
    "http://[::1]:8080/",
  ];
  for (const url of casos) {
    const r = await assertSafeFetchTarget(url, { allowHttp: true, resolve: noDns });
    assertEquals(r.ok, false, `${url} deveria ser recusado`);
  }
});

Deno.test("assertSafeFetchTarget - exige https quando allowHttp=false", async () => {
  const r = await assertSafeFetchTarget("http://n8n.minhaempresa.com.br/healthz", { resolve: noDns });
  assertEquals(r.ok, false);
});

Deno.test("assertSafeFetchTarget - libera host publico https com allowHttp", async () => {
  const r = await assertSafeFetchTarget("https://n8n.minhaempresa.com.br/healthz", { resolve: noDns });
  assertEquals(r.ok, true);
  const r2 = await assertSafeFetchTarget("http://n8n.minhaempresa.com.br/healthz", { allowHttp: true, resolve: noDns });
  assertEquals(r2.ok, true);
});

Deno.test("assertSafeFetchTarget - DNS rebinding: host publico resolvendo para interno", async () => {
  const resolve = async () => ["127.0.0.1"];
  const r = await assertSafeFetchTarget("https://rebind.atacante.com/hook", { resolve });
  assertEquals(r.ok, false);
});

Deno.test("assertSafeFetchTarget - um dos AAAA interno basta para recusar", async () => {
  const resolve = async () => ["93.184.216.34", "::1"];
  const r = await assertSafeFetchTarget("https://misto.atacante.com/hook", { resolve });
  assertEquals(r.ok, false);
});

Deno.test("assertSafeFetchTarget - host que nao resolve e recusado", async () => {
  const r = await assertSafeFetchTarget("https://nao-existe.invalid/hook", { resolve: async () => [] });
  assertEquals(r.ok, false);
});

Deno.test("assertSafeFetchTarget - IP publico literal passa sem DNS", async () => {
  let chamou = false;
  const r = await assertSafeFetchTarget("https://93.184.216.34/hook", {
    resolve: async () => { chamou = true; return []; },
  });
  assertEquals(r.ok, true);
  assertEquals(chamou, false);
});

Deno.test("assertSafeFetchTarget - protocolo nao suportado", async () => {
  for (const url of ["ftp://example.com/x", "file:///etc/passwd", "javascript:alert(1)"]) {
    const r = await assertSafeFetchTarget(url, { allowHttp: true, resolve: noDns });
    assertEquals(r.ok, false, `${url} deveria ser recusado`);
  }
});

Deno.test("assertSafeFetchTarget - IPv4 interno embutido em IPv6 (forma do parser de URL)", async () => {
  for (const url of [
    "https://[::ffff:127.0.0.1]/x",
    "https://[::ffff:169.254.169.254]/x",
    "https://[::ffff:10.0.0.5]/x",
    "https://[64:ff9b::a9fe:a9fe]/x",
    "https://[2002:7f00:1::1]/x",
    "https://[::7f00:1]/x",
    "https://[ff02::1]/x",
  ]) {
    const r = await assertSafeFetchTarget(url, { resolve: noDns });
    assertEquals(r.ok, false, `${url} deveria ser recusado`);
  }
  assertEquals(isBlockedIPv6("::ffff:8.8.8.8"), false);
});

Deno.test("assertSafeFetchTarget - ponto final nao esconde nome interno", async () => {
  for (const url of ["https://localhost./x", "https://metadata.google.internal./x"]) {
    const r = await assertSafeFetchTarget(url, { resolve: noDns });
    assertEquals(r.ok, false, `${url} deveria ser recusado`);
  }
});

Deno.test("assertSafeFetchTarget - nome que comeca com fc/fd/fe8 nao e tratado como IPv6", async () => {
  for (const url of ["https://fcbrindes.com.br/x", "https://fdx.com/x", "https://feab.com.br/x"]) {
    const r = await assertSafeFetchTarget(url, { resolve: noDns });
    assertEquals(r.ok, true, `${url} deveria passar`);
  }
});
