import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('pedidos de desconto: canal de tempo real', () => {
  it('cada widget usa um canal próprio', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/dashboard/MyDiscountRequestsWidget.tsx'),
      'utf8',
    );
    expect(source).toContain('.channel(`dar-seller-${userId}-${channelSuffix}`)');
    expect(source).toContain('const channelSuffix = useId();');
  });
});
