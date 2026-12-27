import { describe, expect, it } from 'vitest';
import { adminGroup } from '@/components/layout/sidebar/adminGroup';
import { cadastrosNavItems } from '@/components/layout/sidebar/cadastros-nav-items';

const hrefs = cadastrosNavItems.map((item) => item.href);

describe('cadastros-nav-items', () => {
  it('mantem as telas que existiam nas duas listas divergentes', () => {
    // lista do modulo extraido
    expect(hrefs).toContain('/admin/tags-automaticas');
    expect(hrefs).toContain('/admin/grupos-similares');
    expect(hrefs).toContain('/admin/faqs');
    // lista que ficou inline no adminGroup
    expect(hrefs).toContain('/admin/categoria-a-revisar');
    expect(hrefs).toContain('/admin/dados-backend');
  });

  it('nao repete nenhuma rota', () => {
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('e a fonte unica dos filhos de Cadastros no menu Admin', () => {
    const cadastros = adminGroup.items.find((item) => item.href === '/admin/cadastros');
    expect(cadastros?.children).toBe(cadastrosNavItems);
  });
});
