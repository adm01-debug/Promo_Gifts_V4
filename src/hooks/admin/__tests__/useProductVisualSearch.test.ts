/**
 * Contrato da busca por foto: corpo enviado à edge function, normalização da
 * resposta e tradução dos erros que a função devolve.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invokeMock(...args) } },
}));

// `useMutation` devolve as próprias opções: o teste executa só a `mutationFn`.
vi.mock('@tanstack/react-query', () => ({
  useMutation: (opts: unknown) => opts,
}));

import {
  MATCH_LABELS,
  mensagemDeErro,
  normalizar,
  useProductVisualSearch,
  type VisualSearchResult,
} from '../useProductVisualSearch';

/** Bytes iniciais de um JPEG real: o upload confere o magic number antes de enviar. */
const BYTES_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

/** File com leitura em base64 previsível, sem depender do FileReader do jsdom. */
function arquivoFake(conteudo: BlobPart = BYTES_JPEG): File {
  return new File([conteudo], 'foto.jpg', { type: 'image/jpeg' });
}

/** Mesmo File, com `size` forjado para exercitar o limite de tamanho. */
function arquivoDeTamanho(bytes: number): File {
  const file = arquivoFake();
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}

function extrairMutationFn(resultado: unknown): (f: File) => Promise<VisualSearchResult> {
  const opts = resultado as { mutationFn?: (f: File) => Promise<VisualSearchResult> };
  if (typeof opts?.mutationFn !== 'function') throw new Error('mutationFn não encontrada');
  return opts.mutationFn;
}

beforeEach(() => {
  invokeMock.mockReset();
});

describe('normalizar', () => {
  it('preenche o que a função omitir sem quebrar a tela', () => {
    const r = normalizar({ products: [{ id: 'p-1' }] });
    expect(r.detectedClass).toBe('desconhecido');
    expect(r.confidence).toBe(0);
    expect(r.totalCandidates).toBe(0);
    expect(r.products[0]).toMatchObject({
      id: 'p-1',
      name: '—',
      sku: '',
      price: null,
      images: [],
      matchType: 'keyword',
    });
  });

  it('mapeia a resposta completa para o formato da tela', () => {
    const r = normalizar({
      analysis: { detected_class: 'mug', confidence: 0.82, search_terms: ['caneca', 'mug'] },
      total_candidates: 120,
      products: [
        {
          id: 'p-9',
          name: 'Caneca Branca',
          sku: 'SKU-9',
          category_name: 'Canecas',
          price: 12.5,
          images: ['https://exemplo/img.jpg'],
          relevance: 0.91,
          match_type: 'exact_hash',
          match_reason: 'hash igual',
        },
      ],
    });
    expect(r).toMatchObject({ detectedClass: 'mug', confidence: 0.82, totalCandidates: 120 });
    expect(r.products[0]).toMatchObject({
      categoryName: 'Canecas',
      price: 12.5,
      matchType: 'exact_hash',
      matchReason: 'hash igual',
    });
    expect(MATCH_LABELS[r.products[0].matchType]).toBe('imagem idêntica');
  });
});

describe('mensagemDeErro', () => {
  it('explica a chave ausente, o limite de uso e a sessão sem permissão', () => {
    expect(mensagemDeErro(new Error('ROBOFLOW_NOT_CONFIGURED: x'))).toContain('Conexões');
    expect(mensagemDeErro(new Error('Edge Function returned 429'))).toContain('Espere um minuto');
    expect(mensagemDeErro(new Error('401 Unauthorized'))).toContain('Entre de novo');
    expect(mensagemDeErro(new Error('falha de rede'))).toBe('falha de rede');
  });
});

describe('mutationFn', () => {
  it('manda a imagem em base64 para product-visual-search', async () => {
    invokeMock.mockResolvedValue({ data: { products: [] }, error: null });
    const run = extrairMutationFn(useProductVisualSearch());

    await run(arquivoFake());

    expect(invokeMock).toHaveBeenCalledTimes(1);
    const [nome, opts] = invokeMock.mock.calls[0] as [string, { body: { imageBase64: string } }];
    expect(nome).toBe('product-visual-search');
    expect(typeof opts.body.imageBase64).toBe('string');
    expect(opts.body.imageBase64.length).toBeGreaterThan(0);
  });

  it('propaga o erro da função com o código, para a tela traduzir', async () => {
    invokeMock.mockResolvedValue({
      data: { error: 'Roboflow API não configurada.', code: 'ROBOFLOW_NOT_CONFIGURED' },
      error: null,
    });
    const run = extrairMutationFn(useProductVisualSearch());

    await expect(run(arquivoFake())).rejects.toThrow(/ROBOFLOW_NOT_CONFIGURED/);
  });

  it('propaga erro de transporte da própria invocação', async () => {
    invokeMock.mockResolvedValue({ data: null, error: { message: 'Edge Function returned 429' } });
    const run = extrairMutationFn(useProductVisualSearch());

    await expect(run(arquivoFake())).rejects.toThrow(/429/);
  });

  it('recusa .jpg cujo conteúdo não é JPEG, sem chamar a função', async () => {
    const run = extrairMutationFn(useProductVisualSearch());

    await expect(run(arquivoFake('MZ\x90\x00'))).rejects.toThrow(/não corresponde/);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('aceita foto de 6 MB (teto da tela casa com o contrato de 10M chars)', async () => {
    invokeMock.mockResolvedValue({ data: { products: [] }, error: null });
    const run = extrairMutationFn(useProductVisualSearch());

    await run(arquivoDeTamanho(6 * 1024 * 1024));

    expect(invokeMock).toHaveBeenCalledTimes(1);
  });
});
