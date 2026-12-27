import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

/** Dependência presa só pela versão maior muda sozinha entre um deploy e outro. */
const LOOSE = /from\s+['"](?:jsr:|npm:|https:\/\/esm\.sh\/)@supabase\/supabase-js@\d+['"]/;
/** Em PR aberta quando a regra entrou. */
const PENDING = new Set(["eventos-inbox"]);

Deno.test("funções não importam o cliente Supabase só pela versão maior", async () => {
  const loose: string[] = [];
  const root = new URL("../", import.meta.url);
  for await (const entry of Deno.readDir(root)) {
    if (!entry.isDirectory || PENDING.has(entry.name)) continue;
    const file = new URL(`${entry.name}/index.ts`, root);
    const source = await Deno.readTextFile(file).catch(() => "");
    if (LOOSE.test(source)) loose.push(entry.name);
  }
  assertEquals(loose, []);
});
