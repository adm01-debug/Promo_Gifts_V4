import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: fromMock } }));

import {
  magazineUserTemplatesService,
  pickTemplateBranding,
  pickTemplateContent,
} from '../magazineUserTemplatesService';

const row = {
  id: 't1',
  name: 'Meu azul',
  template_id: 'catalog-list',
  owner_id: 'u1',
  organization_id: 'org1',
  shared_in_org: false,
  branding: { colors: { primary: '#111', secondary: '#222', text: '#333' }, clientName: 'ACME' },
  content_settings: { showPrice: true, __magazine_import_v2: { x: 1 }, introText: 'Oi' },
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
};

function chain(result: unknown) {
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'limit', 'single']) {
    b[m] = vi.fn(() => b);
  }
  b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return b;
}

describe('magazineUserTemplatesService', () => {
  beforeEach(() => fromMock.mockReset());

  it('pickTemplateBranding mantém só cores e categoria (sem identidade do cliente)', () => {
    expect(
      pickTemplateBranding({
        clientName: 'ACME',
        colors: { primary: '#1', text: '#2', x: 'y' },
        category: null,
      }),
    ).toEqual({
      colors: { primary: '#1', text: '#2' },
      category: null,
    });
    expect(pickTemplateBranding('lixo')).toEqual({});
  });

  it('pickTemplateContent descarta chaves internas "__*" e objetos', () => {
    expect(
      pickTemplateContent({
        showPrice: false,
        __magazine_import_v2: { a: 1 },
        nested: { a: 1 },
        introText: 'x',
      }),
    ).toEqual({
      showPrice: false,
      introText: 'x',
    });
  });

  it('list mapeia linhas e usa a tabela magazine_templates', async () => {
    const b = chain({ data: [row], error: null });
    fromMock.mockReturnValue(b);
    const list = await magazineUserTemplatesService.list();
    expect(fromMock).toHaveBeenCalledWith('magazine_templates');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 't1', templateId: 'catalog-list', sharedInOrg: false });
    expect(list[0].content).toEqual({ showPrice: true, introText: 'Oi' });
    expect(list[0].branding).toEqual({
      colors: { primary: '#111', secondary: '#222', text: '#333' },
    });
  });

  it('list propaga erro', async () => {
    fromMock.mockReturnValue(chain({ data: null, error: { message: 'boom' } }));
    await expect(magazineUserTemplatesService.list()).rejects.toThrow(/boom/);
  });

  it('createFromMagazine valida nome (vazio e > 120) antes de ir ao banco', async () => {
    const magazine = {
      templateId: 'catalog-list',
      branding: {},
      content: {},
      organizationId: null,
    } as never;
    await expect(
      magazineUserTemplatesService.createFromMagazine({ ownerId: 'u1', magazine, name: '   ' }),
    ).rejects.toThrow(/nome/i);
    await expect(
      magazineUserTemplatesService.createFromMagazine({
        ownerId: 'u1',
        magazine,
        name: 'x'.repeat(121),
      }),
    ).rejects.toThrow(/120/);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('createFromMagazine recusa compartilhar sem organização', async () => {
    const magazine = {
      templateId: 'catalog-list',
      branding: {},
      content: {},
      organizationId: null,
    } as never;
    await expect(
      magazineUserTemplatesService.createFromMagazine({
        ownerId: 'u1',
        magazine,
        name: 'ok',
        sharedInOrg: true,
      }),
    ).rejects.toThrow(/organiza/i);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('createFromMagazine grava owner, template base e só campos de estilo', async () => {
    const b = chain({ data: row, error: null });
    fromMock.mockReturnValue(b);
    await magazineUserTemplatesService.createFromMagazine({
      ownerId: 'u1',
      name: '  Meu azul ',
      sharedInOrg: true,
      magazine: {
        templateId: 'catalog-list',
        organizationId: 'org1',
        branding: {
          clientName: 'ACME',
          colors: { primary: '#1', secondary: '#2', text: '#3' },
          category: null,
        },
        content: { showPrice: true, __magazine_import_v2: {} },
      } as never,
    });
    expect(b.insert).toHaveBeenCalledWith({
      owner_id: 'u1',
      organization_id: 'org1',
      name: 'Meu azul',
      template_id: 'catalog-list',
      branding: { colors: { primary: '#1', secondary: '#2', text: '#3' }, category: null },
      content_settings: { showPrice: true },
      shared_in_org: true,
    });
  });

  it('remove/rename/setShared falham quando a RLS não afeta nenhuma linha (não é o dono)', async () => {
    fromMock.mockReturnValue(chain({ data: [], error: null }));
    await expect(magazineUserTemplatesService.remove('t1')).rejects.toThrow(/dono/);
    await expect(magazineUserTemplatesService.rename('t1', 'novo')).rejects.toThrow(/dono/);
    await expect(magazineUserTemplatesService.setShared('t1', true)).rejects.toThrow(/dono/);
  });

  it('remove ok quando a linha é afetada', async () => {
    const b = chain({ data: [{ id: 't1' }], error: null });
    fromMock.mockReturnValue(b);
    await expect(magazineUserTemplatesService.remove('t1')).resolves.toBeUndefined();
    expect(b.eq).toHaveBeenCalledWith('id', 't1');
  });
});
