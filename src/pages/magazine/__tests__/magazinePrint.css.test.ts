import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const css = readFileSync(resolve(__dirname, '../magazine.css'), 'utf8');
const semantic = ":is(header, nav, aside, [role='navigation'])";

describe('impressão da revista', () => {
  it('cabeçalho e coluna dos modelos mantêm o flex ou a grade', () => {
    expect(css).toContain(`.mag-print-root ${semantic}:not(.flex, .grid)`);
    expect(css).toContain(`.mag-print-root ${semantic}.flex {\n    display: flex !important;`);
    expect(css).toContain(`.mag-print-root ${semantic}.grid {\n    display: grid !important;`);
  });
});
