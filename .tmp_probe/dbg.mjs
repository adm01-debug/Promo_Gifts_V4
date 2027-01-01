import jspdf from 'file:///home/joaquim_ataides/projetos/Promo_Gifts_V4/node_modules/jspdf/dist/jspdf.node.min.js';
const doc = new jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
doc.setFontSize(9); doc.setFont('helvetica', 'normal');
const cliente = 'Cliente Teste E747 ' + 'longo '.repeat(20).trim();
const prefixo = 'Cliente: ';
const primeiraLargura = 182 - doc.getTextWidth(prefixo);
const linhas = doc.splitTextToSize(cliente, primeiraLargura);
console.log('linhas', linhas.length, JSON.stringify(linhas));
console.log('widths', linhas.map((l) => doc.getTextWidth(l).toFixed(1)));
