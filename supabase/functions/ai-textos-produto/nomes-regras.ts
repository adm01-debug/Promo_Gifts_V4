/**
 * Regras do nome completado: forma, português e base nos dados. Sem rede e sem banco.
 */
import { conferirTexto, semAcento } from './logic.ts';

export const MAX_PALAVRAS = 6;
export const MAX_CARACTERES = 90;

// ─── Dados do produto ───────────────────────────────────────────────────────

export interface ProdutoNome {
  id: string;
  nome: string;
  descricao: string | null;
  descricaoCurta: string | null;
  materiais: string[];
  capacidadeMl: number | null;
  capacidade: string | null;
  medidas: string | null;
  codigos: Array<string | null>;
  criadoEm: string;
}

export interface Grupo {
  /** Nome que os produtos têm (ou tinham) em comum. */
  nome: string;
  produtos: ProdutoNome[];
  /** Nomes de outros produtos ativos que começam igual. */
  ocupados: string[];
}

export const limpar = (v: string | null): string =>
  (v ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/OBS\.?:.*$/is, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** "Plástico Genérico" é marcador do cadastro, não vai para o nome. */
export const materiaisDe = (p: ProdutoNome): string =>
  p.materiais
    .map((m) => m.replace(/\s+gen[eé]ric[oa]\b/giu, '').trim())
    .filter(Boolean)
    .join(', ');

export function capacidadeDe(p: ProdutoNome): string {
  if (p.capacidadeMl && p.capacidadeMl > 0) return `${p.capacidadeMl} ml`;
  return limpar(p.capacidade);
}

/** Tudo o que o modelo recebe sobre o produto; o que não está aqui não entra no nome. */
export function dadosParaNome(p: ProdutoNome): string {
  return [
    p.nome,
    limpar(p.descricao),
    limpar(p.descricaoCurta),
    materiaisDe(p),
    capacidadeDe(p),
    limpar(p.medidas),
  ]
    .filter(Boolean)
    .join('\n');
}

// ─── Forma do complemento ───────────────────────────────────────────────────

/** As mesmas siglas que o banco mantém em maiúsculas (`fn_display_product_name`). */
const SIGLAS = new Map(
  [
    'A3',
    'A4',
    'A5',
    'A6',
    'ABS',
    'B5',
    'B6',
    'COB',
    'EVA',
    'FM',
    'GG',
    'GPS',
    'LCD',
    'LED',
    'MDF',
    'NFC',
    'PET',
    'PP',
    'PU',
    'PVC',
    'RGB',
    'RPET',
    'TNT',
    'TV',
    'USB',
    'UV',
    'XG',
  ].map((s) => [s.toLowerCase(), s]),
);

/** Minúsculas, menos sigla, letra de modelo ("USB-A") e gramatura de tecido ("600D"). */
function caixaDaPalavra(palavra: string): string {
  const manter = /^(?:\p{Lu}+(?:-\p{Lu}+)*|\p{Lu}\p{Ll}+-\p{Lu}+|\d+D)$/u;
  if (manter.test(palavra) && !/^(?:A|E|L|ML|CM|MM)$/.test(palavra)) {
    return palavra;
  }
  return palavra
    .toLocaleLowerCase('pt-BR')
    .split('-')
    .map((p) => SIGLAS.get(p) ?? p)
    .join('-');
}

const comVirgula = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

function formatarVolume(numero: string, unidade: string): string {
  const texto = numero.replace(',', '.');
  // "1.500 ml" é mil e quinhentos; "1.5 l" é um e meio.
  const milhar = /^\d{1,3}\.\d{3}$/.test(numero) && /^ml$/i.test(unidade);
  const valor = Number(milhar ? numero.replace('.', '') : texto);
  const ml = /^ml$/i.test(unidade) ? valor : valor * 1000;
  return ml >= 1000 ? `${comVirgula(ml / 1000)} l` : `${comVirgula(ml)} ml`;
}

const SIGLA_NO_TEXTO = /(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu;

/**
 * Espaços, caixa e unidades no padrão do catálogo. `null` = sigla que não é do banco
 * nem está escrita assim nos dados.
 */
export function padronizarComplemento(bruto: string, dados = ''): string | null {
  const texto = bruto
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:"|''|”)/g, '$1 polegadas')
    .replace(/(\d)\.(\d+)(?=\s*polegadas)/g, '$1,$2')
    .replace(/["“”]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.;,]+\s*$/, '')
    .trim();
  const dosDados = new Set(dados.match(SIGLA_NO_TEXTO) ?? []);
  const fora = (texto.match(SIGLA_NO_TEXTO) ?? []).some(
    (s) => !SIGLAS.has(s.toLowerCase()) && !dosDados.has(s) && !/^(ML|CM|MM|GB)$/.test(s),
  );
  if (fora) return null;
  return texto
    .split(' ')
    .map(caixaDaPalavra)
    .join(' ')
    .replace(/(\d+(?:[.,]\d+)?)\s*(ml|litros?|l)(?![\p{L}\d])/gu, (_t, n: string, u: string) =>
      formatarVolume(n, u),
    )
    .replace(
      /(\d+(?:[.,]\d+)?)\s*(cm|mm)(?![\p{L}\d])/gu,
      (_t, n: string, u: string) => `${comVirgula(Number(n.replace(',', '.')))} ${u}`,
    );
}

const CONECTORES = new Set([
  'a',
  'à',
  'ao',
  'com',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'na',
  'no',
  'para',
  'por',
  'sem',
]);
const ARTIGOS = new Set(['a', 'as', 'o', 'os', 'um', 'uma']);
/** Ligam o substantivo sem preposição: "porta caneta", "imitando madeira", "tipo mosquetão". */
const LIGAM = new Set(['imitando', 'porta', 'simulando', 'tipo']);
/** "plástico ABS", "tecido PVC", "papel kraft": a segunda palavra especifica a primeira. */
const ESPECIFICACOES: Array<[RegExp, RegExp]> = [
  [/^(plastic|tecid)$/, /^(abs|pp|pvc)$/],
  [/^papel$/, /^kraft$/],
];
const UNIDADES = new Set(['cm', 'gb', 'g', 'g/m²', 'kg', 'l', 'm', 'mah', 'ml', 'mm', 'w']);
const MEDIDA_DE_TAMANHO = new Set(['cm', 'm', 'mm']);

interface Palavra {
  texto: string;
  conector: boolean;
  /** Unidade da medida, quando a palavra é um número. */
  unidade: string | null;
}

function separar(texto: string): Palavra[] {
  // A vírgula de enumeração vira um conector; a de casa decimal fica no número.
  const partes = texto
    .replace(/,(?!\d)/g, ' ,')
    .split(' ')
    .filter(Boolean);
  const palavras: Palavra[] = [];
  for (let i = 0; i < partes.length; i++) {
    const atual = partes[i] ?? '';
    const colado = /^(\d+(?:,\d+)?)(cm|gb|g\/m²|g|kg|l|m|mah|ml|mm|w)$/i.exec(atual);
    const proxima = (partes[i + 1] ?? '').toLowerCase();
    if (colado) {
      palavras.push({ texto: atual, conector: false, unidade: (colado[2] ?? '').toLowerCase() });
    } else if (/^\d+(?:,\d+)?$/.test(atual) && UNIDADES.has(proxima)) {
      palavras.push({ texto: `${atual} ${proxima}`, conector: false, unidade: proxima });
      i++;
    } else {
      const solta = atual.toLowerCase();
      const conector = solta === ',' || CONECTORES.has(solta) || ARTIGOS.has(solta);
      palavras.push({ texto: atual, conector, unidade: null });
    }
  }
  return palavras;
}

/** Forma comparável de uma palavra: sem acento, gênero nem plural. */
export function raiz(palavra: string): string {
  let r = semAcento(palavra).replace(/oes$/, 'ao').replace(/ais$/, 'al');
  if (r === 'inoxidavel') r = 'inox';
  // Aqui o gênero muda a coisa: bolsa não é bolso.
  if (/^bols[ao]s?$/.test(r)) return r.replace(/s$/, '');
  if (r.length > 3) r = r.replace(/s$/, '');
  if (r.length > 3) r = r.replace(/[ao]$/, '');
  return r;
}

const raizes = (lista: string): Set<string> => new Set(lista.split(' ').map(raiz));

const CORES = raizes(
  'amarelo azul bege branco bronze champagne chumbo cinza colorido cor cores creme dourado ' +
    'grafite incolor laranja lilás marfim marinho marrom multicor natural nude ouro pink prata prateado ' +
    'preto rosa roxo transparente turquesa verde vermelho vinho violeta',
);
const ELOGIOS = raizes(
  'ajustável-perfeito alta bonito charmoso compacto confortável diferenciado durável elegante ' +
    'especial estiloso excelente exclusivo funcional ideal incrível inovador lindo luxo luxuoso ' +
    'moderno ótimo perfeito premium prático qualidade requintado resistente simples sofisticado ' +
    'super versátil design',
);
const SO_TAMANHO = raizes(
  'altura comprimento diâmetro dimensão dimensões espessura largura medida medidas ' +
    'profundidade tamanho x',
);
/** Substantivos que só entram no nome depois de preposição ("em bambu", "com tampa"). */
const PEDEM_PREPOSICAO = raizes(
  'abs acabamento acrílico aço alça algodão alumínio bambu base berço bolso borracha botão ' +
    'caderneta caderno caixa caneta capa carregador cerâmica chaveiro clipe cobre ' +
    'compartimento cordão cortiça couro cristal detalhe estojo feltro fibra fone formato ' +
    'garrafa inox juta kraft linho lona madeira metal microfibra mosquetão neoprene níquel ' +
    'nylon palha papel pegador plástico poliéster polipropileno ponteira porcelana pp pu pvc ' +
    'rpet silicone suporte tampa textura vidro zamac zinco zíper',
);
/** Podem ficar entre a preposição e o substantivo: "com dois compartimentos". */
const QUANTIDADES = raizes('um uma dois duas três quatro cinco seis sete oito nove dez');
/** Depois de outra palavra são adjetivo: "caneta plástica", "clipe plástico". */
const TAMBEM_ADJETIVOS = raizes('acrílico plástico');
/** Aparecem em "com detalhe em bambu" sem afirmar nada sozinhas. */
const PALAVRAS_DE_LIGACAO = raizes('acabamento detalhe formato capacidade');

/** O que o dado permite dizer com outra palavra. */
const EQUIVALENTES: Array<[RegExp, string]> = [
  [/\bpu\b/, 'couro sintético'],
  [/\bpp\b/, 'polipropileno plástico'],
  [/\babs\b/, 'plástico'],
  [/\brpet\b/, 'pet reciclado'],
  [/\bbamboo\b/, 'bambu'],
  [/\binoxidavel\b/, 'inox'],
  [/\d\s*(?:"|''|”)/, 'polegadas'],
];

const POR_EXTENSO = ['dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];

/** O que o dado permite dizer com outra palavra; "quatro bolsos" vale "4 bolsos". */
function ampliar(dados: string): string {
  const plano = semAcento(dados);
  const extras = EQUIVALENTES.filter(([re]) => re.test(plano)).map(([, v]) => v);
  POR_EXTENSO.forEach((palavra, i) => {
    const n = String(i + 2);
    if (new RegExp(`\\b${palavra}\\b`).test(plano)) extras.push(n);
    if (new RegExp(`(?<![\\d.,x])${n}\\s+[a-z]{3}`).test(plano)) {
      extras.push(palavra === 'tres' ? 'três' : palavra);
    }
  });
  return [dados, ...extras].join('\n');
}

function raizesDosDados(dados: string): Set<string> {
  const plano = semAcento(dados);
  // "8varetas" do fornecedor também vale como "8 varetas".
  const soltos = plano.replace(/(\d)(?=\p{L}{2})/gu, '$1 ');
  return new Set(
    [plano, soltos]
      .join(' ')
      .split(/[^\p{L}\d]+/u)
      .filter(Boolean)
      .map(raiz),
  );
}

/** Chave que ignora ordem, preposição, gênero, plural e forma de escrever a capacidade. */
export function chaveDoNome(nome: string): string {
  const padrao = padronizarComplemento(nome.replace(/\p{Lu}{2,}/gu, (s) => s.toLowerCase()));
  const marcas = separar(padrao ?? nome)
    .filter((p) => !p.conector)
    .map((p) => (p.unidade ? p.texto.replace(' ', '') : raiz(p.texto)))
    .filter((r) => r !== 'aco');
  return [...new Set(marcas)].sort().join(' ');
}

export type Veredito = { ok: true; nome: string } | { ok: false; motivo: string };

const recusa = (motivo: string): Veredito => ({ ok: false, motivo });

const ehQuantidade = (texto: string): boolean =>
  /^\d+$/.test(texto) || QUANTIDADES.has(raiz(texto));

function conferirGramatica(palavras: Palavra[]): string | null {
  if (palavras[palavras.length - 1]?.conector) return 'frase incompleta';
  for (let i = 0; i < palavras.length; i++) {
    const p = palavras[i];
    if (!p) continue;
    const antes = palavras[i - 1];
    const emenda = antes?.conector && antes.texto !== 'e' && antes.texto !== ',';
    if (p.conector && emenda && !ARTIGOS.has(p.texto)) return 'frase incompleta';
    if (p.conector || p.unidade || !PEDEM_PREPOSICAO.has(raiz(p.texto))) continue;
    const adjetivo = TAMBEM_ADJETIVOS.has(raiz(p.texto)) && antes && !antes.conector;
    const composto = raiz(p.texto) === 'inox' && antes && raiz(antes.texto) === 'aco';
    const especifica =
      antes &&
      ESPECIFICACOES.some(([base, fim]) => base.test(raiz(antes.texto)) && fim.test(raiz(p.texto)));
    let j = i - 1;
    while (j >= 0 && ehQuantidade(palavras[j]?.texto ?? '')) j--;
    const ligado = palavras[j]?.conector || LIGAM.has((palavras[j]?.texto ?? '').toLowerCase());
    if (!ligado && !composto && !adjetivo && !especifica) {
      return `falta preposição antes de "${p.texto}"`;
    }
  }
  return null;
}

const MATERIAIS =
  /(?<!\p{L})(?:pl[aá]stic[oa]s?|papel|bambu|madeira|inox|alum[ií]nio|vidro|cer[aâ]mica|poli[eé]ster|nylon|algod[aã]o|tnt|pvc|pu|eva|abs|pp|couro|metal|silicone|borracha|juta)(?!\p{L})/giu;
const PLASTICOS = new Set(['pvc', 'pp', 'abs', 'eva', 'pu']);

/** "Leque de plástico em inox": sinal de descrição trocada no fornecedor. */
function materialDiferente(nome: string, palavras: Palavra[]): boolean {
  if (palavras[0]?.texto !== 'em') return false;
  const fim = palavras.findIndex((p, i) => i > 0 && p.conector);
  const inicio = palavras.slice(1, fim === -1 ? undefined : fim).map((p) => p.texto);
  const achar = (t: string) => (t.toLocaleLowerCase('pt-BR').match(MATERIAIS) ?? []).map(raiz);
  const doNome = achar(nome);
  const novos = achar(inicio.join(' '));
  if (doNome.length === 0 || novos.length === 0) return false;
  // Garrafa plástica em PVC só detalha o plástico.
  if (doNome.includes(raiz('plástico')) && novos.every((m) => PLASTICOS.has(m))) return false;
  return !novos.some((m) => doNome.includes(m));
}

/** Aplica todas as regras do nome a um complemento proposto. */
export function avaliarComplemento(produto: ProdutoNome, proposto: string): Veredito {
  const nome = produto.nome.trim();
  let bruto = proposto.trim();
  if (bruto.toLowerCase().startsWith(`${nome.toLowerCase()} `)) bruto = bruto.slice(nome.length);
  if (!bruto.trim()) return recusa('os dados não mostram diferença clara');
  const originais = dadosParaNome(produto);
  const complemento = padronizarComplemento(bruto, originais);
  if (complemento === null) return recusa('sigla fora do padrão');
  const semGramatura = complemento.replace(/g\/m²/g, 'g');
  // Só passam a vírgula de enumeração ("caderneta, caneta") e a decimal ("1,7").
  if (/[^\p{L}\d ,-]| ,|,(?![ \d])|^,|,$/u.test(semGramatura)) {
    return recusa('pontuação no meio');
  }
  if (/\d\s*x\s*\d/i.test(complemento)) return recusa('só a medida não diferencia');

  const palavras = separar(complemento);
  const conteudo = palavras.filter((p) => !p.conector);
  if (conteudo.length === 0) return recusa('os dados não mostram diferença clara');
  if (conteudo.length > MAX_PALAVRAS) return recusa(`mais de ${MAX_PALAVRAS} palavras`);

  const textos = conteudo.filter((p) => !p.unidade).map((p) => p.texto);
  for (const texto of textos) {
    const r = raiz(texto);
    if (SO_TAMANHO.has(r)) return recusa('só a medida não diferencia');
    if (CORES.has(r)) return recusa(`cor no nome ("${texto}")`);
    if (ELOGIOS.has(r)) return recusa(`elogio no nome ("${texto}")`);
    if (/\d/.test(texto) && !/^(?:\d+(?:,\d+)?|\d+d|a[3-6]|b[56])$/i.test(texto)) {
      return recusa('código no nome');
    }
  }
  if (/^\d+(?:,\d+)?$/.test(conteudo[conteudo.length - 1]?.texto ?? '')) {
    return recusa('número solto');
  }
  if (conteudo.every((p) => p.unidade && MEDIDA_DE_TAMANHO.has(p.unidade))) {
    return recusa('só a medida não diferencia');
  }

  const gramatica = conferirGramatica(palavras);
  if (gramatica) return recusa(gramatica);

  const vistas = new Set(
    separar(nome.toLocaleLowerCase('pt-BR'))
      .filter((p) => !p.conector)
      .map((p) => (p.unidade ? p.unidade : raiz(p.texto))),
  );
  // Outro nome para o material que já está escrito também é repetição.
  if (/\bpu\b/i.test(nome)) for (const r of raizes('couro sintético')) vistas.add(r);
  if (/couro sint[eé]tico/i.test(nome)) vistas.add('pu');
  if (/(^| )em /i.test(nome) && palavras[0]?.texto === 'em') {
    return recusa('o nome já diz o material');
  }
  if (/(\d)\s*(ml|l)(?![\p{L}\d])/iu.test(nome)) {
    vistas.add('ml');
    vistas.add('l');
  }
  for (const p of conteudo) {
    const marca = p.unidade ?? raiz(p.texto);
    if (vistas.has(marca)) return recusa(`repete o que o nome já diz ("${p.texto}")`);
    vistas.add(marca);
  }
  if (materialDiferente(nome, palavras)) return recusa('o nome já diz outro material');

  const dados = ampliar(originais);
  const conhecidas = raizesDosDados(dados);
  for (const texto of textos) {
    const faltando = texto
      .split('-')
      .some((t) => !conhecidas.has(raiz(t)) && !PALAVRAS_DE_LIGACAO.has(raiz(t)));
    if (faltando) return recusa(`sem base nos dados: "${texto}"`);
  }
  const problemas = conferirTexto({ titulo: complemento, descricao: '', resumo: '' }, dados, {
    nome,
    codigos: produto.codigos,
  });
  if (problemas.length > 0) return recusa(`sem base nos dados: ${problemas.join(', ')}`);

  const novo = `${nome} ${complemento}`;
  if (novo.length > MAX_CARACTERES) return recusa(`passa de ${MAX_CARACTERES} caracteres`);
  return { ok: true, nome: novo };
}

/** Decide o grupo inteiro: nome que ficaria igual ao de outro produto não é usado. */
export function decidirGrupo(grupo: Grupo, respostas: Map<number, string>): Veredito[] {
  const vereditos = grupo.produtos.map((p, i) =>
    respostas.has(i)
      ? avaliarComplemento(p, respostas.get(i) ?? '')
      : recusa('o modelo não respondeu este produto'),
  );
  const ocupadas = new Set(grupo.ocupados.map(chaveDoNome));
  const contagem = new Map<string, number>();
  for (const v of vereditos) {
    if (v.ok) contagem.set(chaveDoNome(v.nome), (contagem.get(chaveDoNome(v.nome)) ?? 0) + 1);
  }
  return vereditos.map((v) => {
    if (!v.ok) return v;
    const chave = chaveDoNome(v.nome);
    return (contagem.get(chave) ?? 0) > 1 || ocupadas.has(chave)
      ? recusa('outro produto ficaria com o mesmo nome')
      : v;
  });
}
