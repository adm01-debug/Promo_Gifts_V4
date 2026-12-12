/**
 * GUARD (E-4 / L1155): a pontuação de qualidade do Magic Up precisa passar pelo
 * wrapper de edge (timeout + retry). Chamada direta a supabase.functions.invoke
 * deixava a tela em "gerando" indefinidamente quando a edge de score pendurava,
 * com a imagem já paga e invisível para o vendedor.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SOURCE_PATH = resolve(process.cwd(), 'src/hooks/intelligence/useMagicUpGeneration.ts');
const source = readFileSync(SOURCE_PATH, 'utf8');

describe('useMagicUpGeneration — pontuação de qualidade (E-4)', () => {
  it('chama magic-up-score pelo invokeEdge com timeout explícito', () => {
    expect(source).toContain("invokeEdge<MagicUpQualityDiagnosis>('magic-up-score'");
    expect(source).toMatch(/timeoutMs:\s*15_000/);
  });

  it('não chama a edge de score direto pelo supabase.functions', () => {
    expect(source).not.toMatch(/functions\s*\.\s*invoke<MagicUpQualityDiagnosis>/);
  });

  it('mantém o fallback local quando o score falha', () => {
    expect(source).toContain('return fallback;');
  });
});
