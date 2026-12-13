/**
 * Guarda de honestidade do painel "Prompts IA" (anexo B linha 62).
 *
 * `mockup_prompt_configs` era editado pelo admin, mas nenhuma edge nem o front
 * liam a tabela: `generate-mockup` virou compositor deterministico (a rota de IA
 * foi removida) e o texto da tecnica vem de `src/hooks/mockup/techniquePrompts.ts`.
 * O painel continua existindo (historico/auditoria), mas precisa AVISAR que a
 * edicao nao altera a imagem gerada. Se o aviso sumir - ou se alguem voltar a
 * ligar a config na geracao - este teste acusa.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const MANAGER = path.join(ROOT, "src/components/admin/MockupPromptManager.tsx");
const PAGE = path.join(ROOT, "src/pages/admin/AdminPromptsIAPage.tsx");
const GENERATE_MOCKUP = path.join(ROOT, "supabase/functions/generate-mockup/index.ts");
const TECHNIQUE_PROMPTS = path.join(ROOT, "src/hooks/mockup/techniquePrompts.ts");

function listar(base: string, ext: string[]): string[] {
  const saida: string[] = [];
  for (const entrada of readdirSync(base)) {
    const completo = path.join(base, entrada);
    if (statSync(completo).isDirectory()) saida.push(...listar(completo, ext));
    else if (ext.some((e) => completo.endsWith(e))) saida.push(completo);
  }
  return saida;
}

describe("painel Prompts IA nao promete efeito que nao existe", () => {
  it("o gestor de prompts exibe o aviso de legado", () => {
    const fonte = readFileSync(MANAGER, "utf8");
    expect(fonte).toContain('data-testid="mockup-prompts-legado-aviso"');
    expect(fonte).toContain("Estes prompts não são usados na geração atual");
    expect(fonte).toContain("(legado)");
  });

  it("a pagina admin nao descreve o painel como gerador ativo de IA", () => {
    const fonte = readFileSync(PAGE, "utf8");
    expect(fonte).not.toContain("Gerencie prompts do gerador de mockups e modelos de IA");
  });

  it("nenhuma edge function le mockup_prompt_configs (contrato do aviso)", () => {
    const edges = listar(path.join(ROOT, "supabase/functions"), [".ts"]);
    const leitores = edges
      .filter((arquivo) => !arquivo.endsWith(".test.ts"))
      .filter((arquivo) => readFileSync(arquivo, "utf8").includes("mockup_prompt_configs"));
    expect(leitores).toEqual([]);
  });

  it("o gerador de mockup e compositor deterministico e o prompt da tecnica vem do front", () => {
    const edge = readFileSync(GENERATE_MOCKUP, "utf8");
    expect(edge).toContain("deterministic canvas compositor");
    const prompts = readFileSync(TECHNIQUE_PROMPTS, "utf8");
    expect(prompts.length).toBeGreaterThan(0);
  });
});
