import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Painéis que só funcionavam no tema claro (texto claro sobre caixa branca no escuro). */
const PAINEIS = [
  'src/components/admin/CapacityForecastCard.tsx',
  'src/components/admin/ops/SpotHealthCard.tsx',
  'src/pages/admin/ObservabilityDashboard.tsx',
];

describe('painéis de administração no tema escuro', () => {
  it.each(PAINEIS)('%s usa as cores do tema nas caixas', (arquivo) => {
    const fonte = readFileSync(resolve(process.cwd(), arquivo), 'utf8');
    expect(fonte).not.toMatch(/\bbg-white\b|hover:bg-gray-50\b/);
  });
});
