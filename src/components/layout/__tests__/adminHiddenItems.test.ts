import { describe, expect, it } from 'vitest';
import { filterDevOnlyItems } from '@/lib/navigation/filter-dev-only-items';
import { adminGroup } from '../sidebar/adminGroup';
import { adminHiddenItems } from '../sidebar/adminHiddenItems';

const hrefs = (roles: { isDev: boolean; isAdmin: boolean; isSupervisorOrAbove: boolean }) =>
  filterDevOnlyItems(adminHiddenItems, roles).map((i) => i.href);

describe('menu admin: telas que não tinham item', () => {
  it('estão dentro do grupo Admin', () => {
    for (const item of adminHiddenItems) expect(adminGroup.items).toContain(item);
  });

  it('supervisor vê só o que pode abrir', () => {
    expect(hrefs({ isDev: false, isAdmin: false, isSupervisorOrAbove: true })).toEqual([
      '/admin/roles',
    ]);
  });

  it('admin não vê as telas técnicas', () => {
    expect(hrefs({ isDev: false, isAdmin: true, isSupervisorOrAbove: true })).toEqual([
      '/admin/roles',
      '/admin/permissoes',
      '/admin/role-permissoes',
      '/admin/video-variantes',
    ]);
  });
});
