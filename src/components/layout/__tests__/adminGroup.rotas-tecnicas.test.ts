import { describe, it, expect } from 'vitest';
import { adminGroup } from '@/components/layout/sidebar/adminGroup';

describe('menu Admin — telas técnicas', () => {
  it.each(['/admin/rate-limit', '/admin/login-attempts', '/admin/consumo-ia'])(
    '%s tem item só para dev',
    (href) => {
      expect(adminGroup.items.find((item) => item.href === href)?.devOnly).toBe(true);
    },
  );
});
