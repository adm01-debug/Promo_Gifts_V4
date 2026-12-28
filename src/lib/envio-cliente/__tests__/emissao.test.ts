import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  rpc: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'vend-1' } } } }) },
    storage: { from: () => ({ upload: mocks.upload }) },
  },
}));
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: mocks.rpc }));
vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: mocks.invoke }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));

import {
  AVISO_INDISPONIVEL,
  AVISO_NAO_LIBERADO,
  emitirEnvio,
  KIT_TEM_MATERIAL_PREPARADO,
  listarEnvios,
  type PedidoEnvio,
} from '../emissao';

const PDF = new Blob(['%PDF-1.4 x']);

function pedido(extra: Partial<PedidoEnvio> = {}): PedidoEnvio {
  return {
    envioId: 'envio-1',
    tipo: 'revista',
    materialId: 'rev-1',
    empresaId: 'emp-1',
    contatoId: 'cont-1',
    canais: ['whatsapp'],
    cadencia: null,
    titulo: 'Revista de Natal',
    mensagem: 'Segue',
    nomeArquivo: 'Revista de Natal',
    arquivo: async () => PDF,
    ...extra,
  };
}

beforeEach(() => {
  mocks.upload.mockReset().mockResolvedValue({ error: null });
  mocks.rpc.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
  mocks.invoke.mockReset();
});

it('a chave do envio de imagem e revista acompanha o catálogo do kit', () => {
  const catalogo = readFileSync(
    'supabase/functions/_shared/promo-tarefas/contratos.gerado.ts',
    'utf8',
  );
  expect(KIT_TEM_MATERIAL_PREPARADO).toBe(catalogo.includes('"material.preparado@1"'));
});

describe('imagem e revista', () => {
  it('sem o tipo no kit não sobe arquivo nem grava: avisa que não está liberado', async () => {
    const res = await emitirEnvio(pedido(), { kitTemMaterial: false });
    expect(res).toEqual({ ok: false, aviso: AVISO_NAO_LIBERADO });
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('guarda na pasta do vendedor e registra só a referência interna', async () => {
    expect(await emitirEnvio(pedido(), { kitTemMaterial: true })).toEqual({ ok: true });
    const [caminho] = mocks.upload.mock.calls[0] ?? [];
    expect(caminho).toMatch(/^vend-1\/envio-1\/[0-9a-f]{12}-Revista-de-Natal\.pdf$/);
    const [funcao, args] = mocks.rpc.mock.calls[0] ?? [];
    expect(funcao).toBe('registrar_envio_cliente');
    expect(args.p_arquivos).toEqual([
      expect.objectContaining({
        ref: `gifts:envio-cliente/${caminho}`,
        mime: 'application/pdf',
        bytes: PDF.size,
        sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    ]);
    expect(JSON.stringify(args)).not.toContain('http');
  });

  it('arquivo já guardado numa tentativa anterior não impede o registro', async () => {
    mocks.upload.mockResolvedValue({ error: { message: 'The resource already exists' } });
    expect(await emitirEnvio(pedido(), { kitTemMaterial: true })).toEqual({ ok: true });
  });

  it('banco sem a pasta ou sem a função: indisponível, nunca erro técnico', async () => {
    mocks.upload.mockResolvedValue({ error: { message: 'Bucket not found' } });
    expect(await emitirEnvio(pedido(), { kitTemMaterial: true })).toEqual({
      ok: false,
      aviso: AVISO_INDISPONIVEL,
    });
    mocks.upload.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'x' } });
    expect(await emitirEnvio(pedido(), { kitTemMaterial: true })).toEqual({
      ok: false,
      aviso: AVISO_INDISPONIVEL,
    });
    expect(await listarEnvios('revista', 'rev-1')).toBeNull();
  });

  it('quem não é dono nem supervisor recebe o motivo em português', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'material_nao_encontrado' },
    });
    expect(await emitirEnvio(pedido(), { kitTemMaterial: true })).toEqual({
      ok: false,
      aviso: 'Só o dono do material e supervisor ou acima podem enviar.',
    });
  });
});

describe('orçamento', () => {
  const orcamento = () => pedido({ tipo: 'orcamento', materialId: 'orc-1' });

  it('enquanto a cópia não leva o PDF, nada é entregue nem registrado', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: { status: 400 } });
    expect(await emitirEnvio(orcamento())).toEqual({ ok: false, aviso: AVISO_NAO_LIBERADO });
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('simula, entrega o PDF ao Champions e só então pede o envio', async () => {
    const ordem: string[] = [];
    mocks.invoke.mockImplementation(async (_fn, { body }) => {
      if (body.sonda) return { data: { aceita_pdf: true }, error: null };
      ordem.push(`pdf:${atob(body.pdf_base64).slice(0, 4)}`);
      return { data: { ok: true }, error: null };
    });
    mocks.rpc.mockImplementation(async (_fn, args) => {
      ordem.push(args.p_simular ? 'simula' : 'registra');
      return { data: { ok: true }, error: null };
    });
    expect(await emitirEnvio(orcamento())).toEqual({ ok: true });
    expect(ordem).toEqual(['simula', 'pdf:%PDF', 'registra']);
  });

  it('PDF acima do que o Champions guarda não é entregue', async () => {
    mocks.invoke.mockResolvedValue({ data: { aceita_pdf: true }, error: null });
    const grande = new Blob(['%PDF', new Uint8Array(10 * 1024 * 1024)]);
    const res = await emitirEnvio(pedido({ tipo: 'orcamento', arquivo: async () => grande }));
    expect(res).toMatchObject({ ok: false });
    expect(mocks.invoke).toHaveBeenCalledTimes(1); // só a sonda
  });

  it('Champions sem o PDF: o envio não é pedido', async () => {
    mocks.invoke.mockImplementation(async (_fn, { body }) =>
      body.sonda
        ? { data: { aceita_pdf: true }, error: null }
        : { data: null, error: { status: 502 } },
    );
    const res = await emitirEnvio(orcamento());
    expect(res.ok).toBe(false);
    expect(mocks.rpc).toHaveBeenCalledTimes(1); // só a simulação
  });
});
