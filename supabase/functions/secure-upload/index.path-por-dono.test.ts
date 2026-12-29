/**
 * #4584 — o arte de personalização é gravado na pasta do próprio dono.
 *
 * O bucket `personalization-images` é privado e a leitura em storage.objects é
 * por dono (pasta raiz do objeto = auth.uid()). Se a edge `secure-upload`
 * gravasse arte em `verified/<folder>/…` sem o user_id, o dono não conseguiria
 * ler o que ele mesmo enviou (o primeiro segmento deixaria de casar com
 * auth.uid()) e o arquivo ficaria sem leitor legítimo.
 *
 * Rodam via o shim `tests/edge-functions/secure-upload.path-por-dono.test.ts`
 * (`supabase/functions/**` não está no include do vitest.config.ts). O path é
 * calculado aqui com a MESMA expressão do handler, porque `index.ts` importa
 * módulos `npm:`/`https:` do Deno e não é importável sob Node.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const USER_ID = "8f1c2b7e-4a3d-4e2a-9c1b-0d5e6f7a8b9c";

function buildFileName(opts: {
  targetPrefix: string;
  userId: string;
  folder: string;
  now: number;
  rand: string;
  ext: string;
}): string {
  const ownerSegment = opts.targetPrefix === "verified" ? `${opts.userId}/` : "";
  return `${opts.targetPrefix}/${ownerSegment}${opts.folder}/${opts.now}-${opts.rand}.${opts.ext}`;
}

describe("secure-upload — pasta do arte (#4584)", () => {
  it("arte verificado entra em verified/<user_id>/<pasta>/…", () => {
    const p = buildFileName({
      targetPrefix: "verified",
      userId: USER_ID,
      folder: "artwork",
      now: 1700000000000,
      rand: "abc123",
      ext: "png",
    });
    expect(p).toBe(`verified/${USER_ID}/artwork/1700000000000-abc123.png`);
    expect(p.split("/")[1]).toBe(USER_ID);
  });

  it("quarentena continua com prefixo fixo, sem user_id (só a equipe de segurança lê)", () => {
    const p = buildFileName({
      targetPrefix: "suspect",
      userId: USER_ID,
      folder: "artwork",
      now: 1700000000000,
      rand: "abc123",
      ext: "png",
    });
    expect(p).toBe("suspect/artwork/1700000000000-abc123.png");
  });
});

describe("secure-upload — contrato do fonte", () => {
  const src = readFileSync(
    path.resolve(process.cwd(), "supabase/functions/secure-upload/index.ts"),
    "utf8",
  );

  it("monta o path com o segmento do dono e grava a auditoria com o mesmo formato", () => {
    expect(src).toContain('const ownerSegment = targetPrefix === "verified" ? `${auth.userId}/` : "";');
    expect(src).toContain("${targetPrefix}/${ownerSegment}${folder}/");
    expect(src).toContain("auditData.path = `verified/${auth.userId}/${folder}/${safeName}`;");
  });
});
