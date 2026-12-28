import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('lista de orçamentos vazia por falha', () => {
  it('não oferece criar um orçamento', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/pages/quotes/QuotesListPage.tsx'),
      'utf8',
    );
    expect(source).toMatch(/: error\s*\?\s*undefined[^\n]*\n\s*:\s*\{ label: 'Criar Orçamento'/);
  });
});
