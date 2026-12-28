/**
 * Contrato de origem — ai-textos-produto. O comportamento é testado em Deno
 * (`supabase/functions/ai-textos-produto/*_test.ts`); aqui ficam as travas que
 * não podem sair do código.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (arquivo: string) =>
  readFileSync(
    resolve(__dirname, '../../../supabase/functions/ai-textos-produto', arquivo),
    'utf8',
  );

describe('ai-textos-produto — travas do código', () => {
  it('só o agendador chama', () => {
    expect(ler('index.ts')).toContain("secretEnvName: 'CRON_SECRET'");
    expect(ler('index.ts')).toContain('if (!auth.ok)');
  });

  it('usa somente o DeepSeek Flash', () => {
    expect(ler('logic.ts')).toContain("export const MODEL = 'deepseek-flash'");
    expect(ler('logic.ts')).not.toMatch(/deepseek-[\w.-]*pro/);
  });

  it('tem teto diário e teto da carga inicial', () => {
    expect(ler('run.ts')).toContain("motivo: 'teto_diario'");
    expect(ler('run.ts')).toContain("motivo: 'teto_carga_inicial'");
  });

  it('os nomes repetidos usam a mesma chamada com teto e nascem desligados', () => {
    expect(ler('nomes-run.ts')).toContain('chamarComReserva(');
    expect(ler('nomes-run.ts')).toContain('if (!ligacao.ligado) return null');
    expect(ler('nomes.ts')).toContain("ligado: campo(value, 'ligado') === true");
  });
});
