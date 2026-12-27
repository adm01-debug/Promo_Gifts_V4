/**
 * Texto da ficha técnica da XBZ (PDF do próprio site), linha a linha.
 *
 * O PDF quebra a medida no meio ("31,7" numa linha, "cm x 3,5 cm" na outra) e separa o
 * título do valor ("Medidas Aproximadas para Gravação Faca" / "Chef 7 pol. (A x L): …").
 * Sem juntar, a medida da gravação vira medida de peça e a da peça se perde.
 */
// `\b` não serve aqui: para o JavaScript "Xícara" começa com um "x" solto.
const RESTO = /^(cm|x)(?![\p{L}])/iu;

/** A linha parou no meio da medida e esta é a continuação dela. */
const completa = (aberta: string, resto: string) =>
  (/\d$/.test(aberta) && RESTO.test(resto)) ||
  (/\d\s*cm$/i.test(aberta) && /^(\([^)]*\)\s*)?x(?![\p{L}])/iu.test(resto)) ||
  (/\sx$/i.test(aberta) && /^\d/.test(resto));

export function juntarLinhas(texto: string): string {
  const linhas: string[] = [];
  for (const crua of texto.split(/\r?\n/)) {
    const linha = crua.replace(/\s+/g, " ").trim();
    if (!linha) continue;
    const anterior = linhas.at(-1) ?? "";
    if (RESTO.test(linha) && !completa(anterior, linha) && !/\([^)]*$/.test(anterior)) {
      // A descrição pode vir no meio da medida: o resto volta para a linha que ficou aberta.
      // Sem linha aberta não há peça a que atribuir a medida, e ela não entra.
      const aberta = linhas.findLastIndex((l) => l.includes(":") && completa(l, linha));
      if (aberta >= 0) linhas[aberta] += ` ${linha}`;
      continue;
    }
    const continua = completa(anterior, linha) ||
      anterior.endsWith(":") ||
      (/^medidas?\b/i.test(anterior) && !anterior.includes(":")) ||
      /\([^)]*$/.test(anterior) ||
      /\(A x[^)]*\)$/i.test(anterior);
    if (continua) linhas[linhas.length - 1] = `${anterior} ${linha}`;
    else linhas.push(linha);
  }
  // "19,3 cm (ponta a ponta) x 1,1 cm": o comentário no meio partia a medida em duas.
  return linhas.join("\n").replace(/(\d\s*cm)\s*\([^)]*\)\s*(?=x\s)/gi, "$1 ");
}

export interface ItemDeTexto {
  str: string;
  transform: number[];
}

/** Itens soltos do PDF viram linhas pela altura em que foram escritos na página. */
export function linhasDaPagina(itens: ItemDeTexto[]): string {
  const linhas: string[] = [];
  let altura: number | null = null;
  let linha = "";
  for (const item of itens) {
    const y = Math.round(item.transform[5]);
    if (altura !== null && Math.abs(y - altura) > 2) {
      linhas.push(linha);
      linha = "";
    }
    linha += (linha && !linha.endsWith(" ") ? " " : "") + item.str;
    altura = y;
  }
  linhas.push(linha);
  return linhas.join("\n");
}
