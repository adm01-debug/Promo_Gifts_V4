/** Contrato de resposta que a tela espera de envio-canais e o pedido que material-arquivo aceita. */
import { describe, expect, it, vi } from 'vitest';
import { consultarCanais } from '@/lib/envio-cliente/consultas';
import { MaterialArquivoSchemaV1 } from '../../contracts/webhook-schemas';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: invoke }));

describe("'envio-canais'", () => {
  it('devolve os canais do vendedor', async () => {
    const canais = [{ canal: 'email', pronto: false, falta: 'vendedor_sem_conta' }];
    invoke.mockResolvedValueOnce({ data: { canais }, error: null });
    expect(await consultarCanais()).toEqual(canais);
    expect(invoke.mock.calls[0]?.[0]).toBe('envio-canais');
  });

  it('erro ou formato estranho vira "sem resposta", e a tela deixa enviar', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { status: 502 } });
    expect(await consultarCanais()).toBeNull();
    invoke.mockResolvedValueOnce({ data: { canais: 'x' }, error: null });
    expect(await consultarCanais()).toBeNull();
  });
});

describe("'material-arquivo'", () => {
  it('o pedido do Zapp é o envio e a referência', () => {
    const pedido = {
      gifts_envio_id: '7d1c0a52-3b1e-4a57-9d55-2f4f0b7c9a10',
      ref: 'gifts:envio-cliente/vendedor/envio/revista.pdf',
    };
    expect(MaterialArquivoSchemaV1.safeParse(pedido).success).toBe(true);
    expect(MaterialArquivoSchemaV1.safeParse({ ref: pedido.ref }).success).toBe(false);
  });
});
