import { describe, it, expect, vi, beforeEach } from 'vitest';
import { saveMockupPdf } from '@/lib/mockup-pdf';

const pdf = vi.hoisted(() => ({
  addImage: vi.fn(),
  save: vi.fn(),
  text: vi.fn(),
  setFontSize: vi.fn(),
  setTextColor: vi.fn(),
  create: vi.fn(),
}));
vi.mock('jspdf', () => ({
  jsPDF: function jsPDFMock(options: { orientation: string }) {
    pdf.create(options);
    return {
      ...pdf,
      internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
    };
  },
}));

const image = { data: 'data:image/png;base64,AAAA', format: 'PNG' as const };

describe('saveMockupPdf', () => {
  beforeEach(() => vi.clearAllMocks());

  it('centraliza a imagem na folha e completa a extensão', async () => {
    await saveMockupPdf({ ...image, width: 1000, height: 1000 }, { fileName: 'mockup' });

    expect(pdf.create).toHaveBeenCalledWith(expect.objectContaining({ orientation: 'portrait' }));
    expect(pdf.addImage).toHaveBeenCalledWith(
      image.data,
      'PNG',
      0,
      43.5,
      210,
      210,
      undefined,
      'FAST',
    );
    expect(pdf.save).toHaveBeenCalledWith('mockup.pdf');
    expect(pdf.text).not.toHaveBeenCalled();
  });

  it('com cabeçalho escreve produto e técnica acima da imagem', async () => {
    await saveMockupPdf(
      { ...image, width: 1000, height: 1000 },
      { fileName: 'a.pdf', heading: { title: 'Caneca', subtitle: 'Técnica: Laser' } },
    );

    expect(pdf.text).toHaveBeenCalledWith('Caneca', 10, 12);
    expect(pdf.text).toHaveBeenCalledWith('Técnica: Laser', 10, 18);
    const [, , , y] = pdf.addImage.mock.calls[0] ?? [];
    expect(y).toBeGreaterThanOrEqual(22);
    expect(pdf.save).toHaveBeenCalledWith('a.pdf');
  });
});
