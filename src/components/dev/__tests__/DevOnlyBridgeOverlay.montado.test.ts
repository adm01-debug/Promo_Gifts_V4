import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('painel de métricas da ponte', () => {
  it('está montado no app (antes só o teste o usava)', () => {
    const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(app).toContain('<DevOnlyBridgeOverlay />');
  });
});
