import { vi, describe, it, expect, beforeEach } from 'vitest';

const selectCrmById = vi.fn();
vi.mock('@/lib/crm-db', () => ({ selectCrmById: (...args: unknown[]) => selectCrmById(...args) }));

import { fetchClientBranding } from '../whitelabel-comparison';

beforeEach(() => {
  selectCrmById.mockReset();
});

describe('fetchClientBranding', () => {
  it('leva nome, logo e primeira cor da marca cadastrados no CRM', async () => {
    selectCrmById.mockResolvedValue({
      id: 'c1',
      razao_social: 'Acme LTDA',
      nome_fantasia: 'Acme',
      logo_url: 'https://exemplo.com/logo.png',
      brand_colors: ['#0057B8', '#FFFFFF'],
    });

    await expect(fetchClientBranding('c1')).resolves.toEqual({
      name: 'Acme',
      logoUrl: 'https://exemplo.com/logo.png',
      brandColor: '#0057b8',
    });
    expect(selectCrmById).toHaveBeenCalledWith('companies', 'c1', expect.any(String));
  });

  it('sem cliente não consulta o CRM', async () => {
    await expect(fetchClientBranding(null)).resolves.toBeNull();
    expect(selectCrmById).not.toHaveBeenCalled();
  });

  it('CRM indisponível não impede o PDF: cai no cabeçalho genérico', async () => {
    selectCrmById.mockRejectedValue(new Error('fora do ar'));

    await expect(fetchClientBranding('c1')).resolves.toBeNull();
  });
});
