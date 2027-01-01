import { generateKitPDF } from '@/utils/kitPdfGenerator';
import { writeFileSync } from 'node:fs';

const state: any = {
  name: 'Kit Teste E747', kitType: 'montado', box: null, items: [], personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 0, availableVolume: 0, volumeUsedPercent: 0, totalWeight: 0, boxPrice: 0, itemsPrice: 0,
  personalizationPrice: 0, totalPrice: 0, isValid: true, validationErrors: [],
};
const casos: Array<[string, string]> = [
  ['palavras_longo', `Cliente Teste E747 ${'longo '.repeat(20)}`.trim()],
  ['palavra_gigante_acentos', `Cliente Teste E747 ${'ç'.repeat(150)}`],
  ['nome_120_acentos', `Açaí & Companhia — Cliente Teste E747 ${'ç'.repeat(90)}`],
];
for (const [nome, label] of casos) {
  const blob = generateKitPDF({ kitState: state, kitQuantity: 1, clientLabel: label });
  const buf = Buffer.from(await blob.arrayBuffer());
  writeFileSync(`/tmp/e747probe/${nome}.pdf`, buf);
  const texto = buf.toString('latin1');
  // extrai os Tj do PDF
  const tjs = [...texto.matchAll(/\(((?:\\.|[^)])*)\)\s*Tj/g)].map((x) => x[1]);
  const idx = tjs.findIndex((t) => t.includes('Cliente:') || /^[çlo]{5}/.test(t));
  console.log(nome, 'bytes=', buf.length, 'linhas:', JSON.stringify(tjs.slice(0, 8)));
}
