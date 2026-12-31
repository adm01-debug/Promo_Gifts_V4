/**
 * magazineService.publish — contrato com `magazine_publish_v2`.
 *
 * A revista não tem link público: finalizar é só congelar o conteúdo. A tela
 * depende do status confirmado pelo banco, nunca do token que ele ainda guarda.
 *
 *  1) `magazine_publish_v2` confirma → publish() resolve com status `published`.
 *  2) O token não chega à tela, e o cliente não gera nenhum.
 *  3) Sem token no banco, a finalização continua valendo.
 *  4) A função recusa → publish() falha e a revista segue rascunho.
 *  5) A função responde sem mudar o status → publish() falha.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// Mock Supabase in-memory de `magazine_publish_v2` e da leitura seguinte.
// ---------------------------------------------------------------------------

interface MagRow {
  id: string;
  owner_id: string;
  organization_id: string | null;
  title: string;
  subtitle: string | null;
  template_id: string;
  branding: Record<string, unknown>;
  content_settings: Record<string, unknown>;
  page_order: number[] | null;
  status: string;
  public_token: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  edit_version: number;
}

const state = vi.hoisted(() => {
  const row: MagRow = {
    id: 'mag_pub_1',
    owner_id: 'u1',
    organization_id: null,
    title: 'Rev',
    subtitle: null,
    template_id: 'editorial-vogue',
    branding: {},
    content_settings: {},
    page_order: null,
    status: 'draft',
    public_token: null,
    published_at: null,
    created_at: '2026-07-15T00:00:00Z',
    updated_at: '2026-07-15T00:00:00Z',
    deleted_at: null,
    edit_version: 0,
  };
  return {
    row,
    /** Como o banco reage à finalização neste cenário. */
    banco: 'confirma' as 'confirma' | 'nao_muda' | 'recusa',
    emiteToken: true,
    randomBytesCalled: false,
  };
});

const builder = vi.hoisted(() => {
  return (table: string) => {
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = () => q;
    q.is = () => q;
    q.order = () =>
      Promise.resolve({
        data: table === 'magazine_items' ? [] : [state.row],
        error: null,
      });
    q.maybeSingle = () =>
      Promise.resolve({
        data: table === 'magazines' ? state.row : null,
        error: null,
      });
    q.insert = () => Promise.resolve({ error: null });
    q.delete = () => q;
    return q;
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (t: string) => builder(t),
    rpc: (name: string) => {
      if (name !== 'magazine_publish_v2') return { data: null, error: null };
      if (state.banco === 'recusa') {
        // A função levanta exceção e toda a mudança de status é revertida.
        return { data: null, error: { message: 'magazine_publish_token_missing' } };
      }
      if (state.emiteToken) state.row.public_token = 'ab'.repeat(16);
      if (state.banco === 'confirma') state.row.status = 'published';
      state.row.edit_version++;
      return {
        data: { public_token: state.row.public_token, edit_version: state.row.edit_version },
        error: null,
      };
    },
  },
}));

// Espia crypto.getRandomValues para provar que o cliente não gera token.
beforeEach(() => {
  state.row.status = 'draft';
  state.row.public_token = null;
  state.row.published_at = null;
  state.row.edit_version = 0;
  state.banco = 'confirma';
  state.emiteToken = true;
  state.randomBytesCalled = false;
  const original = globalThis.crypto?.getRandomValues?.bind(globalThis.crypto);
  if (original) {
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((buf) => {
      state.randomBytesCalled = true;
      return original(buf);
    });
  }
});

// import DEPOIS dos mocks
import { magazineService } from '@/services/magazineService';

describe('publish() — finalizar a revista', () => {
  it('resolve com o status confirmado pelo banco e sem token na tela', async () => {
    const result = await magazineService.publish('mag_pub_1', 0);
    expect(result.status).toBe('published');
    expect(result).not.toHaveProperty('publicToken');
  });

  it('o cliente não gera token (crypto.getRandomValues não é chamado)', async () => {
    await magazineService.publish('mag_pub_1', 0);
    expect(state.randomBytesCalled).toBe(false);
  });

  it('finaliza mesmo quando o banco não emite token', async () => {
    state.emiteToken = false;
    const result = await magazineService.publish('mag_pub_1', 0);
    expect(result.status).toBe('published');
  });

  it('banco recusa: falha explícita e a revista segue rascunho', async () => {
    state.banco = 'recusa';
    await expect(magazineService.publish('mag_pub_1', 0)).rejects.toThrow(
      'magazine_publish_token_missing',
    );
    expect(state.row.status).toBe('draft');
  });

  it('banco responde sem mudar o status: não vira falso sucesso', async () => {
    state.banco = 'nao_muda';
    await expect(magazineService.publish('mag_pub_1', 0)).rejects.toThrow(
      'O banco não confirmou a finalização da revista.',
    );
  });
});
