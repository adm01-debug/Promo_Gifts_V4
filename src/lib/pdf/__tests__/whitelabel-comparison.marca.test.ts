import { describe, it, expect, vi, beforeEach } from 'vitest';

const selectCrmById = vi.fn();
vi.mock('@/lib/crm-db', () => ({
  selectCrmById: (...args: unknown[]) => selectCrmById(...args),
}));

import { fetchClientBranding } from '../whitelabel-comparison';

describe('fetchClientBranding (E048)', () => {
  beforeEach(() => selectCrmById.mockReset());

  it('sem cliente escolhido não consulta o CRM', async () => {
    expect(await fetchClientBranding(null)).toBeNull();
    expect(selectCrmById).not.toHaveBeenCalled();
  });

  it('traz nome, logo e a primeira cor da marca do CRM', async () => {
    selectCrmById.mockResolvedValue({
      id: 'c-1',
      title: 'Metalúrgica Alfa',
      nome_fantasia: null,
      razao_social: 'Alfa Ltda',
      logo_url: 'https://cdn.exemplo/alfa.png',
      brand_colors: ['#0055AA', '#FF9900'],
    });

    const branding = await fetchClientBranding('c-1');

    expect(selectCrmById).toHaveBeenCalledWith('companies', 'c-1', expect.any(String));
    expect(branding).toEqual({
      name: 'Metalúrgica Alfa',
      logoUrl: 'https://cdn.exemplo/alfa.png',
      brandColor: '#0055aa',
    });
  });

  it('lê cores_marca quando brand_colors está vazio', async () => {
    selectCrmById.mockResolvedValue({
      id: 'c-2',
      title: 'Beta SA',
      brand_colors: null,
      cores_marca: ['#AABBCC'],
    });

    const branding = await fetchClientBranding('c-2');

    expect(branding?.brandColor).toBe('#aabbcc');
    expect(branding?.logoUrl).toBeNull();
  });

  it('empresa sem nenhum dado de marca devolve null (PDF neutro)', async () => {
    selectCrmById.mockResolvedValue({ id: 'c-3', title: '', logo_url: '  ' });
    expect(await fetchClientBranding('c-3')).toBeNull();
  });

  it('ponte do CRM fora do ar não derruba a exportação', async () => {
    selectCrmById.mockRejectedValueOnce(new Error('crm-db-bridge 503'));
    await expect(fetchClientBranding('c-4')).resolves.toBeNull();
  });
});
