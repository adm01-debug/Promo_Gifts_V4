import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpcCalls: [] as unknown[],
  rpcData: null as unknown,
  rpcError: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => {
      mocks.rpcCalls.push({ fn, args });
      return Promise.resolve({ data: mocks.rpcData, error: mocks.rpcError });
    },
  },
}));

const { useAsiaImageQueue, useAsiaImageQueueRequeue, parseAsiaQueueOverview } = await import(
  '@/hooks/admin/useAsiaImageQueue'
);

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const PAYLOAD = {
  generated_at: '2026-12-06T08:43:30.793388+00:00',
  totais: {
    itens: 61,
    concluidos: 52,
    pendentes: 0,
    enviando: 9,
    com_erro: 0,
    tentativas_total: 14801,
    ultimo_concluido: '2026-06-27T06:31:15.75859+00:00',
  },
  envios_registrados: 21163,
  travados: [
    {
      queue_id: '85639434-4c08-4411-9ad0-7427741f54bc',
      sku: 'CJ4025P',
      produto: 'Kit escritório',
      status: 'uploading',
      tentativas: 6745,
      erro: null,
      tipo_imagem: 'main',
      criada_em: '2026-07-30T06:49:00.066236+00:00',
      atualizada_em: '2026-12-06T08:09:00.086409+00:00',
      dias_na_fila: 129,
      usa_cdn_proprio: false,
    },
  ],
};

beforeEach(() => {
  mocks.rpcCalls = [];
  mocks.rpcData = null;
  mocks.rpcError = null;
});

describe('useAsiaImageQueue', () => {
  it('chama a RPC de resumo e entrega os dados medidos', async () => {
    mocks.rpcData = PAYLOAD;
    const { result } = renderHook(() => useAsiaImageQueue(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mocks.rpcCalls).toEqual([{ fn: 'fn_asia_image_queue_overview', args: undefined }]);
    expect(result.current.data?.totais.tentativas_total).toBe(14801);
    expect(result.current.data?.travados).toHaveLength(1);
    expect(result.current.data?.travados[0].sku).toBe('CJ4025P');
  });

  it('propaga erro de permissão da RPC', async () => {
    mocks.rpcError = { message: 'acesso restrito a administradores' };
    const { result } = renderHook(() => useAsiaImageQueue(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useAsiaImageQueueRequeue', () => {
  it('envia o id da fila e interpreta o retorno', async () => {
    mocks.rpcData = { ok: true, queue_id: 'abc', sku: 'BN10P' };
    const { result } = renderHook(() => useAsiaImageQueueRequeue(), { wrapper });
    result.current.mutate('abc');
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mocks.rpcCalls).toEqual([
      { fn: 'fn_asia_image_queue_requeue', args: { p_queue_id: 'abc' } },
    ]);
    expect(result.current.data).toEqual({ ok: true, motivo: null });
  });

  it('marca ok=false quando o item já concluiu', async () => {
    mocks.rpcData = { ok: false, motivo: 'item_nao_encontrado_ou_concluido' };
    const { result } = renderHook(() => useAsiaImageQueueRequeue(), { wrapper });
    result.current.mutate('xyz');
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ ok: false, motivo: 'item_nao_encontrado_ou_concluido' });
  });
});

describe('parseAsiaQueueOverview', () => {
  it('rejeita payload que não é objeto', () => {
    expect(parseAsiaQueueOverview(null)).toBeNull();
    expect(parseAsiaQueueOverview('erro')).toBeNull();
    expect(parseAsiaQueueOverview([1, 2])).toBeNull();
  });

  it('zera campos ausentes em vez de quebrar a tela', () => {
    const out = parseAsiaQueueOverview({});
    expect(out).not.toBeNull();
    expect(out?.totais.itens).toBe(0);
    expect(out?.totais.ultimo_concluido).toBeNull();
    expect(out?.travados).toEqual([]);
  });

  it('descarta itens inválidos da lista', () => {
    const out = parseAsiaQueueOverview({
      travados: ['lixo', { queue_id: 'a', tentativas: 3, usa_cdn_proprio: true }],
    });
    expect(out?.travados).toHaveLength(1);
    expect(out?.travados[0]).toEqual({
      queue_id: 'a',
      sku: null,
      produto: null,
      status: '',
      tentativas: 3,
      erro: null,
      tipo_imagem: null,
      criada_em: null,
      atualizada_em: null,
      dias_na_fila: 0,
      usa_cdn_proprio: true,
    });
  });
});
