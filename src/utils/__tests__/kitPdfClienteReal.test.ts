/**
 * E747 — o nome do cliente escolhido sai no PDF do kit.
 * Sem mock do jsPDF: gera o arquivo pelo gerador real e lê o texto gravado nele.
 */
import { describe, expect, it } from 'vitest';
import { generateKitPDF } from '../kitPdfGenerator';
import type { KitPdfClient } from '../kitPdfHeader';
import type { KitState } from '@/lib/kit-builder';

const kitState: KitState = {
  name: 'Kit Teste',
  box: null,
  items: [],
  personalization: { box: { enabled: false }, items: {} },
  totalPrice: 0,
  boxPrice: 0,
  itemsPrice: 0,
  personalizationPrice: 0,
  totalWeight: 0,
  usedVolume: 0,
  availableVolume: 0,
  volumeUsagePercent: 0,
  isValid: true,
  validationErrors: [],
};

const PT_POR_MM = 72 / 25.4;
const ALTURA_A4_MM = 297;

function lerArquivo(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    // O jsPDF grava o texto das fontes padrão em WinAnsi.
    leitor.onload = () =>
      resolve(new TextDecoder('windows-1252').decode(leitor.result as ArrayBuffer));
    leitor.onerror = () => reject(new Error('falha ao ler o PDF'));
    leitor.readAsArrayBuffer(blob);
  });
}

async function gerar(cliente?: KitPdfClient | null) {
  const pdf = await lerArquivo(generateKitPDF({ kitState, kitQuantity: 1, cliente }));
  // Cada texto é "<x> <y> Td" seguido de "(texto) Tj"; y em pontos, de baixo para cima.
  const textos = [...pdf.matchAll(/([\d.]+) ([\d.]+) Td\n\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => ({
    texto: m[3].replace(/\\([\\()])/g, '$1'),
    yMm: ALTURA_A4_MM - Number(m[2]) / PT_POR_MM,
  }));
  return { textos, corrido: textos.map((t) => t.texto).join('\n') };
}

/** Texto do arquivo sem o carimbo de data, para comparar dois PDFs. */
const semData = (corrido: string) => corrido.replace(/^Gerado em .*$/m, '');

describe('PDF do kit — cliente escolhido (E747)', () => {
  it('traz o nome uma única vez', async () => {
    const { corrido } = await gerar({
      client_name: 'Cliente Teste E747',
      client_company: 'Cliente Teste E747',
    });
    expect(corrido).toContain('Cliente: Cliente Teste E747\n');
    expect(corrido.match(/Cliente Teste E747/g)).toHaveLength(1);
  });

  it('com contato digitado, a empresa escolhida continua no PDF', async () => {
    const { corrido } = await gerar({
      client_name: 'Contato Fictício',
      client_company: 'Empresa Teste E747',
    });
    expect(corrido).toContain('Cliente: Contato Fictício — Empresa Teste E747');
  });

  it.each<[string, KitPdfClient | null | undefined]>([
    ['sem cliente', undefined],
    ['cliente nulo', null],
    ['objeto vazio', {}],
    ['campos vazios', { client_name: '', client_company: '   ' }],
    ['campos nulos', { client_name: null, client_company: null }],
  ])('%s: sem rótulo, sem "null" e sem "undefined"', async (_caso, cliente) => {
    const { corrido } = await gerar(cliente);
    expect(corrido).toContain('Kit Teste');
    expect(corrido).not.toMatch(/Cliente|undefined|null/);
  });

  it('sem cliente o restante do documento é igual', async () => {
    const com = await gerar({ client_company: 'Empresa Teste E747' });
    const sem = await gerar();
    expect(semData(com.corrido.replace('Cliente: Empresa Teste E747\n', ''))).toBe(
      semData(sem.corrido),
    );
    // Uma linha de cliente cabe na barra: nada abaixo dela muda de lugar.
    expect(com.textos.filter((t) => !t.texto.startsWith('Cliente:')).map((t) => t.yMm)).toEqual(
      sem.textos.map((t) => t.yMm),
    );
  });

  it('nome longo com acentos, "&" e "ç" sai inteiro, em duas linhas dentro da barra azul', async () => {
    const nome = `Açaí & Companhia de Promoções Teste E747 ${'Fictícia '.repeat(10)}LTDA`;
    expect(nome.length).toBeGreaterThanOrEqual(120);

    const { textos } = await gerar({ client_company: nome });
    const i = textos.findIndex((t) => t.texto.startsWith('Cliente: '));
    const [primeira, segunda] = textos.slice(i, i + 2);

    expect(`${primeira.texto} ${segunda.texto}`.replace(/\s+/g, ' ')).toBe(`Cliente: ${nome}`);
    // Com a segunda linha a barra vai de 2mm a 40,2mm e o conteúdo desce junto.
    expect(segunda.yMm).toBeCloseTo(37.2, 1);
    const sem = await gerar();
    const yPreco = (t: typeof textos) => t.find((x) => x.texto === 'Detalhamento de Preços')?.yMm;
    expect(yPreco(textos)! - yPreco(sem.textos)!).toBeCloseTo(4.2, 1);
  });

  it('nome maior que duas linhas é abreviado com reticências', async () => {
    const { textos } = await gerar({ client_company: 'X'.repeat(500) });
    const linhas = textos.filter((t) => /X{5}/.test(t.texto));
    expect(linhas).toHaveLength(2);
    expect(linhas[1].texto.endsWith('…')).toBe(true);
  });

  it('troca e remoção de cliente: cada PDF só com o próprio', async () => {
    const [a, b, nenhum] = await Promise.all([
      gerar({ client_company: 'Cliente A Teste' }),
      gerar({ client_company: 'Cliente B Teste' }),
      gerar(),
    ]);
    expect(a.corrido).toContain('Cliente: Cliente A Teste');
    expect(a.corrido).not.toContain('Cliente B Teste');
    expect(b.corrido).toContain('Cliente: Cliente B Teste');
    expect(b.corrido).not.toContain('Cliente A Teste');
    expect(nenhum.corrido).not.toContain('Cliente');
  });
});
