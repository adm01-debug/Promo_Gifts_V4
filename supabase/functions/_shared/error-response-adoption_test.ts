import { assert, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

/** Funções cujo erro inesperado tem de sair pelo helper, sem a mensagem interna. */
const FUNCTIONS = [
  "audit-suite",
  "bi-copilot",
  "block-ip-temporarily",
  "collections-watcher",
  "connections-auto-test",
  "elevenlabs-scribe-token",
  "favorites-watcher",
  "force-global-logout",
  "get-visitor-info",
  "market-intelligence-insights",
  "ownership-repair",
  "quote-followup-reminders",
  "rls-matrix-export",
  "secrets-manager",
  "webhook-dispatcher",
];

const RAW_ERROR_IN_BODY =
  /JSON\.stringify\(\{[^}]*(?:error|message|detail):\s*(?:msg\b|message\b|[\w()\s]*(?:e|err|error|Err|Error)\??\)?\.message)[^}]*\}\),\s*\{\s*status:\s*500/;

for (const name of FUNCTIONS) {
  Deno.test(`${name} não devolve a mensagem interna do erro`, async () => {
    const source = await Deno.readTextFile(new URL(`../${name}/index.ts`, import.meta.url));
    assertStringIncludes(source, "safeErrorResponse(");
    assert(!RAW_ERROR_IN_BODY.test(source), "resposta 500 ainda carrega a mensagem do erro");
  });
}
