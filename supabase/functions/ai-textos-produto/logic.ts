/**
 * Regras puras da geração automática de texto: configuração, preço, teto de gasto,
 * pedido ao modelo e conferência da resposta. Sem rede e sem banco.
 */
import { buildPrompt, SYSTEM_PROMPT } from '../_shared/copywriting-prompt.ts';

export const FUNCTION_NAME = 'ai-textos-produto';
/** Somente Flash (regra do dono). */
export const MODEL = 'deepseek-flash';
export const MAX_TOKENS = 2048;
export const SETTINGS_KEY = 'ai_textos_produto';
export const STATE_KEY = 'ai_textos_produto_estado';

// ─── Configuração ───────────────────────────────────────────────────────────

export interface Preco {
  entradaCache: number;
  entrada: number;
  saida: number;
}

export interface Config {
  pausado: boolean;
  lote: number;
  tetoDiarioUsd: number;
  tetoCargaInicialUsd: number;
  /** Item da fila criado antes desta data conta no teto da carga inicial. */
  cargaInicialAte: string;
  /** Preço informado pela administração; `undefined` usa a tabela do código. */
  precoFixo?: Preco | null;
}

export const DEFAULT_CONFIG: Config = {
  pausado: false,
  lote: 5,
  tetoDiarioUsd: 0.5,
  tetoCargaInicialUsd: 5,
  cargaInicialAte: '2026-12-28T03:00:00.000Z',
};

const campo = (obj: unknown, nome: string): unknown =>
  typeof obj === 'object' && obj !== null ? Reflect.get(obj, nome) : undefined;

const naoNegativo = (v: unknown, padrao: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : padrao;

export function readConfig(value: unknown): Config {
  const lote = campo(value, 'lote');
  const ate = campo(value, 'carga_inicial_ate');
  const preco = campo(value, 'precos_usd_por_milhao');
  let precoFixo: Preco | null | undefined;
  if (preco !== undefined && preco !== null) {
    const entrada = campo(preco, 'entrada');
    const saida = campo(preco, 'saida');
    precoFixo =
      typeof entrada === 'number' && entrada > 0 && typeof saida === 'number' && saida > 0
        ? { entradaCache: entrada, entrada, saida }
        : null;
  }
  return {
    pausado: campo(value, 'pausado') === true,
    lote:
      typeof lote === 'number' && Number.isInteger(lote) && lote >= 1 && lote <= 20
        ? lote
        : DEFAULT_CONFIG.lote,
    tetoDiarioUsd: naoNegativo(campo(value, 'teto_diario_usd'), DEFAULT_CONFIG.tetoDiarioUsd),
    tetoCargaInicialUsd: naoNegativo(
      campo(value, 'teto_carga_inicial_usd'),
      DEFAULT_CONFIG.tetoCargaInicialUsd,
    ),
    cargaInicialAte:
      typeof ate === 'string' && !Number.isNaN(Date.parse(ate))
        ? ate
        : DEFAULT_CONFIG.cargaInicialAte,
    precoFixo,
  };
}

// ─── Preço (USD por milhão de tokens) ───────────────────────────────────────
// Fonte: https://api-docs.deepseek.com/quick_start/pricing (consultada em 28/12/2026).
// Horário de pico: 01h–04h e 06h–10h UTC, de segunda a sexta; o dobro do reduzido.

const PRECOS: Record<string, { pico: Preco; reduzido: Preco }> = {
  'deepseek-flash': {
    pico: { entradaCache: 0.006, entrada: 0.3, saida: 1.2 },
    reduzido: { entradaCache: 0.003, entrada: 0.15, saida: 0.6 },
  },
};

export function horarioDePico(quando: Date): boolean {
  const dia = quando.getUTCDay();
  const hora = quando.getUTCHours();
  return dia >= 1 && dia <= 5 && ((hora >= 1 && hora < 4) || (hora >= 6 && hora < 10));
}

/** `null` = preço desconhecido: quem chama não pode gastar. */
export function precoDoModelo(
  model: string,
  quando: Date,
  fixo?: Preco | null,
  pior = false,
): Preco | null {
  if (fixo !== undefined) return fixo;
  const tabela = PRECOS[model];
  if (!tabela) return null;
  return pior || horarioDePico(quando) ? tabela.pico : tabela.reduzido;
}

export interface Uso {
  entradaCache: number;
  entrada: number;
  saida: number;
}

export function custoUsd(uso: Uso, preco: Preco): number {
  return (
    (uso.entradaCache * preco.entradaCache +
      uso.entrada * preco.entrada +
      uso.saida * preco.saida) /
    1_000_000
  );
}

export function usoDaResposta(body: unknown): Uso | null {
  const usage = campo(body, 'usage');
  const total = campo(usage, 'prompt_tokens');
  const saida = campo(usage, 'completion_tokens');
  if (typeof total !== 'number' || typeof saida !== 'number') return null;
  const cache = campo(usage, 'prompt_cache_hit_tokens');
  const entradaCache = typeof cache === 'number' ? Math.min(cache, total) : 0;
  return { entradaCache, entrada: total - entradaCache, saida };
}

/** Maior custo que uma chamada pode ter: 1 token a cada 2 caracteres e a saída inteira. */
export function piorCusto(messages: Mensagem[], preco: Preco): number {
  const chars = messages.reduce((n, m) => n + m.content.length, 0);
  return custoUsd({ entradaCache: 0, entrada: Math.ceil(chars / 2), saida: MAX_TOKENS }, preco);
}

// ─── Gasto ──────────────────────────────────────────────────────────────────

export type Carga = 'diaria' | 'inicial';

export interface GastoRow {
  custo: number;
  criadoEm: string;
  carga: Carga;
}

/** Meia-noite de Brasília (UTC-3, sem horário de verão). */
export function inicioDoDia(agora: Date): number {
  const local = new Date(agora.getTime() - 3 * 3_600_000);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 3);
}

export function somarGasto(rows: GastoRow[], agora: Date): { hoje: number; inicial: number } {
  const desde = inicioDoDia(agora);
  let hoje = 0;
  let inicial = 0;
  for (const row of rows) {
    if (Date.parse(row.criadoEm) >= desde) hoje += row.custo;
    if (row.carga === 'inicial') inicial += row.custo;
  }
  return { hoje, inicial };
}

// ─── Pedido ─────────────────────────────────────────────────────────────────

export interface Mensagem {
  role: 'system' | 'user';
  content: string;
}

/** No Só Marcas o campo de certificações traz a garantia do fabricante. */
const certificadoEhGarantia = (ctx: Record<string, unknown>): boolean =>
  ctx.supplier_code === 'SOMARCAS' && texto(ctx.certificates) !== '';

const texto = (v: unknown): string => {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(texto).filter(Boolean).join(', ');
  return '';
};

export function montarMensagens(
  ctx: Record<string, unknown>,
  config: Record<string, unknown>,
  motivoAnterior?: string | null,
): Mensagem[] {
  const medidas = texto(ctx.dimensions_display);
  const capacidade = texto(ctx.capacity);
  // "Plástico Genérico" é marcador do cadastro, não vai para texto de venda.
  const materiais = texto(ctx.materials).replace(/\s+gen[eé]ric[oa]\b/giu, '');
  const limpo = materiais ? { ...ctx, materials: materiais } : ctx;
  const linhas = [
    medidas ? `- Medidas: ${medidas}` : '',
    capacidade ? `- Capacidade: ${capacidade}` : '',
  ].filter(Boolean);
  const semCertificacao = !texto(ctx.certificates) || certificadoEhGarantia(ctx);
  const regras = [
    ...(linhas.length ? ['Dados medidos do produto:', ...linhas, ''] : []),
    'Regras que valem sobre tudo acima:',
    '- Cite somente números, medidas, materiais, certificações, prazos e garantia que aparecem nos dados do produto. Se um dado não aparece, não o mencione.',
    '- Não converta nem arredonde medidas. Não conte partes, funções ou pontos de gravação que os dados não contam.',
    '- "50–10.000 unidades" descreve o público, não o produto: não cite faixa de quantidade nem preço.',
    '- Não cite o fornecedor nem código de referência.',
    ...(semCertificacao
      ? ['- Não há certificação informada: não escreva "certificação" nem "certificado".']
      : []),
    ...(certificadoEhGarantia(ctx)
      ? ['- O que está em "Certificações" é a garantia do fabricante: chame de garantia.']
      : []),
    ...(ctx.min_quantity ? [] : ['- A quantidade mínima não foi informada: não cite quantidade.']),
    ...(motivoAnterior
      ? [`- A tentativa anterior foi recusada (${motivoAnterior}). Corrija.`]
      : []),
  ];
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `${buildPrompt(limpo, config)}\n\n${regras.join('\n')}` },
  ];
}

export function corpoDoPedido(messages: Mensagem[]) {
  return {
    model: MODEL,
    max_tokens: MAX_TOKENS,
    temperature: 0.7,
    // Sem raciocínio: ele é o padrão do modelo, custa saída e pode cortar o JSON.
    thinking: { type: 'disabled' },
    response_format: { type: 'json_object' },
    messages,
  };
}

// ─── Resposta ───────────────────────────────────────────────────────────────

export interface TextoGerado {
  titulo: string;
  descricao: string;
  resumo: string;
}

export type Leitura = { ok: true; texto: TextoGerado } | { ok: false; motivo: string };

const FRASE_COMPLETA = /[.!?]["”')\]]?$/;

export function lerResposta(body: unknown): Leitura {
  const escolhas = campo(body, 'choices');
  const escolha: unknown = Array.isArray(escolhas) ? escolhas[0] : undefined;
  if (campo(escolha, 'finish_reason') === 'length')
    return { ok: false, motivo: 'resposta cortada' };
  const conteudo = campo(campo(escolha, 'message'), 'content');
  if (typeof conteudo !== 'string' || !conteudo.trim()) {
    return { ok: false, motivo: 'resposta vazia' };
  }
  let json: unknown;
  try {
    json = JSON.parse(conteudo);
  } catch {
    return { ok: false, motivo: 'resposta não é JSON' };
  }
  const ler = (nome: string): string => {
    const v = campo(json, nome);
    return typeof v === 'string' ? v.trim() : '';
  };
  const titulo = ler('ai_title');
  const descricao = ler('ai_description');
  const resumo = ler('ai_summary');
  if (!titulo || !descricao || !resumo)
    return { ok: false, motivo: 'faltou título, descrição ou resumo' };
  if (titulo.length > 120) return { ok: false, motivo: 'título longo demais' };
  if (descricao.length < 200 || descricao.length > 1600) {
    return { ok: false, motivo: `descrição com ${descricao.length} caracteres` };
  }
  if (resumo.length > 260) return { ok: false, motivo: 'resumo longo demais' };
  if (!FRASE_COMPLETA.test(descricao) || !FRASE_COMPLETA.test(resumo)) {
    return { ok: false, motivo: 'texto termina no meio da frase' };
  }
  return { ok: true, texto: { titulo, descricao, resumo } };
}

// ─── Conferência contra o contexto ──────────────────────────────────────────

type Familia =
  'comprimento' | 'dados' | 'energia' | 'massa' | 'percentual' | 'potencia' | 'tempo' | 'volume';

const UNIDADES: Record<string, [Familia, number]> = {
  '%': ['percentual', 1],
  ano: ['tempo', 8760],
  anos: ['tempo', 8760],
  cm: ['comprimento', 10],
  dia: ['tempo', 24],
  dias: ['tempo', 24],
  g: ['massa', 1],
  gb: ['dados', 1],
  gr: ['massa', 1],
  gramas: ['massa', 1],
  h: ['tempo', 1],
  hora: ['tempo', 1],
  horas: ['tempo', 1],
  kg: ['massa', 1000],
  l: ['volume', 1000],
  litro: ['volume', 1000],
  litros: ['volume', 1000],
  m: ['comprimento', 1000],
  mah: ['energia', 1],
  meses: ['tempo', 720],
  ml: ['volume', 1],
  mm: ['comprimento', 1],
  mês: ['tempo', 720],
  polegada: ['comprimento', 25.4],
  polegadas: ['comprimento', 25.4],
  semana: ['tempo', 168],
  semanas: ['tempo', 168],
  w: ['potencia', 1],
};

const NUM = String.raw`\d+(?:[.,]\d+)*`;
const NOMES_DE_UNIDADE = Object.keys(UNIDADES)
  .sort((a, b) => b.length - a.length)
  .join('|');
// Uma medida ou uma sequência "21 x 14 x 3 cm", em que a unidade vale para todos.
const MEDIDA = new RegExp(
  String.raw`(?<![\p{L}\d])(${NUM}(?:\s*(?:mm|cm)?\s*[x×]\s*${NUM})*)(?:\s*(${NOMES_DE_UNIDADE})(?![\p{L}\d]))?`,
  'giu',
);

interface Medida {
  bruto: string;
  valor: number;
  familia: Familia | null;
  base: number;
}

function lerNumero(bruto: string, decimalIngles: boolean): number {
  if (!decimalIngles && /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(bruto)) {
    return Number(bruto.replaceAll('.', '').replace(',', '.'));
  }
  return Number(bruto.replace(',', '.'));
}

function medidas(entrada: string, leituraDupla: boolean): Medida[] {
  const achadas: Medida[] = [];
  for (const m of entrada.replaceAll('Ø', ' ').matchAll(MEDIDA)) {
    const [inteiro, sequencia = '', unidade] = m;
    const depois = entrada.charAt(m.index + inteiro.length);
    // "3D", "4K", "2ª": letra colada que não é unidade indica código, não medida.
    if (!unidade && /\p{L}/u.test(depois)) continue;
    const regra = unidade ? UNIDADES[unidade.toLowerCase()] : undefined;
    for (const parte of sequencia.matchAll(new RegExp(NUM, 'g'))) {
      const leituras = [lerNumero(parte[0], false)];
      // O texto do fornecedor mistura "1.500" (mil e quinhentos) e "1.500" (um e meio).
      if (leituraDupla && parte[0].includes('.')) leituras.push(lerNumero(parte[0], true));
      for (const valor of leituras) {
        if (!Number.isFinite(valor)) continue;
        achadas.push({
          bruto: unidade ? `${parte[0]} ${unidade}` : parte[0],
          valor,
          familia: regra?.[0] ?? null,
          base: regra ? valor * regra[1] : valor,
        });
      }
    }
  }
  return achadas;
}

const igual = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));

function medidaPermitida(m: Medida, fontes: Medida[]): boolean {
  return fontes.some((f) => {
    if (!m.familia) return igual(m.valor, f.valor);
    if (f.familia) return f.familia === m.familia && igual(m.base, f.base);
    // Fonte sem unidade ("Capacidade: 500"): vale o número só para tamanho e capacidade.
    return (m.familia === 'comprimento' || m.familia === 'volume') && igual(m.valor, f.valor);
  });
}

export const semAcento = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** [o que o texto afirma, o que precisa existir nos dados, como descrever a falta] */
const AFIRMACOES: Array<[RegExp, RegExp, string]> = [
  [/\baluminio\b/, /\baluminio\b/, 'alumínio'],
  [/\binox(idavel)?\b/, /inox/, 'inox'],
  [/\baco\b(?! inox)/, /\baco\b|inox/, 'aço'],
  [/\bbambu\b/, /bambu|bamboo/, 'bambu'],
  [/\balgodao\b/, /algodao|cotton/, 'algodão'],
  [/\bpoliester\b/, /poliester|polyester|\br?pet\b/, 'poliéster'],
  [/\bcouro\b/, /couro|\bpu\b/, 'couro'],
  [/\bceramica\b/, /ceramica/, 'cerâmica'],
  [/\bporcelana\b/, /porcelana/, 'porcelana'],
  [/\bvidro\b/, /vidro/, 'vidro'],
  [/\bmadeira\b/, /madeira/, 'madeira'],
  [/\bcortica\b/, /cortica/, 'cortiça'],
  [/\bsilicone\b/, /silicone/, 'silicone'],
  [/\bneoprene\b/, /neoprene/, 'neoprene'],
  [/\bnylon\b/, /nylon|poliamida/, 'nylon'],
  [/\bpolipropileno\b/, /polipropileno|\bpp\b/, 'polipropileno'],
  [/\babs\b/, /\babs\b/, 'ABS'],
  [/\btritan\b/, /tritan/, 'tritan'],
  [/\bkraft\b/, /kraft/, 'kraft'],
  [/\bjuta\b/, /juta/, 'juta'],
  [/\blinho\b/, /linho/, 'linho'],
  [/\blona\b/, /lona|canvas/, 'lona'],
  [/\bacrilico\b/, /acrilico/, 'acrílico'],
  [/\bmicrofibra\b/, /microfibra/, 'microfibra'],
  [/\bfeltro\b/, /feltro/, 'feltro'],
  [
    /\bplastico\b/,
    /plastico|\bpp\b|\babs\b|\bps\b|polipropileno|polietileno|poliestireno|pvc|\br?pet\b|acrilico|tritan/,
    'plástico',
  ],
  [/\bmetal\b/, /metal|aluminio|inox|\baco\b|zamac|ferro|cobre|latao/, 'metal'],
  [/reciclad/, /recicl|\brpet\b/, 'material reciclado'],
  [/biodegradavel/, /biodegradavel/, 'biodegradável'],
  [/\batoxic/, /atoxic/, 'atóxico'],
  [/\bbpa\b/, /\bbpa\b/, 'livre de BPA'],
  [/\bfsc\b/, /\bfsc\b/, 'selo FSC'],
  [/\binmetro\b/, /inmetro/, 'Inmetro'],
  [/\banvisa\b/, /anvisa/, 'Anvisa'],
  [/\boeko/, /oeko/, 'Oeko-Tex'],
  [/\biso\b/, /\biso\b/, 'norma ISO'],
  [/certificad|certificac/, /certifi/, 'certificação'],
  [/\bgarantia de\b|\bcom garantia\b/, /garantia/, 'garantia'],
  [/pronta[- ]entrega/, /pronta[- ]entrega/, 'pronta entrega'],
  [/entrega (imediata|rapida|expressa)/, /entrega (imediata|rapida|expressa)/, 'prazo de entrega'],
  [/dias uteis/, /dias uteis/, 'prazo em dias úteis'],
  [/\bacolchoad/, /acolchoad|almofadad/, 'acolchoado'],
  [/\bimpermeavel\b|prova d.agua/, /impermeavel|prova d.agua/, 'impermeável'],
  [/resistente a agua/, /resistente a agua|impermeavel|prova d.agua/, 'resistente à água'],
  [/\btermic[oa]s?\b/, /termic|parede dupla|temperatura/, 'isolamento térmico'],
  [/\bdobravel\b/, /dobravel|retratil/, 'dobrável'],
  [/\brecarregavel\b/, /recarregavel|bateria|mah/, 'recarregável'],
  [/antiderrapante/, /antiderrapante/, 'antiderrapante'],
  [/micro-?ondas|lava-?loucas/, /micro-?ondas|lava-?loucas/, 'uso em micro-ondas ou lava-louças'],
];

const FORNECEDORES = /\b(xbz|asia import|so marcas|stricker)\b/;

/** Os dados que o modelo recebeu, sem identificadores, links nem preços. */
export function dadosDoProduto(
  ctx: Record<string, unknown>,
  config: Record<string, unknown>,
): string {
  return [
    ctx.name,
    ctx.description,
    ctx.short_description,
    ctx.materials,
    ctx.category_type,
    ctx.category_subtype,
    ctx.colors,
    ctx.engraving_type,
    ctx.engraving_areas,
    ctx.packaging_info,
    ctx.min_quantity,
    certificadoEhGarantia(ctx) ? `Garantia: ${texto(ctx.certificates)}` : ctx.certificates,
    ctx.capacity,
    ctx.dimensions_display,
    config.ocasioes,
    config.ctas,
    config.storytelling_template,
  ]
    .map(texto)
    .filter(Boolean)
    .join('\n')
    .replace(/<[^>]*>/g, ' ');
}

/** Devolve o que o texto afirma sem base nos dados; lista vazia = aprovado. */
export function conferirTexto(
  gerado: TextoGerado,
  dados: string,
  produto: { nome: string; codigos: Array<string | null | undefined> },
): string[] {
  const saida = `${gerado.titulo}\n${gerado.descricao}\n${gerado.resumo}`;
  const saidaPlana = semAcento(saida);
  const dadosPlanos = semAcento(dados);
  const nome = semAcento(produto.nome);
  const problemas = new Set<string>();

  const fontes = medidas(dados, true);
  for (const m of medidas(saida, false)) {
    if (!medidaPermitida(m, fontes)) problemas.add(`número "${m.bruto}"`);
  }
  for (const [afirma, base, rotulo] of AFIRMACOES) {
    if (afirma.test(saidaPlana) && !base.test(dadosPlanos)) problemas.add(rotulo);
  }
  const fornecedor = FORNECEDORES.exec(saidaPlana)?.[0];
  if (fornecedor && !nome.includes(fornecedor)) problemas.add('nome do fornecedor');
  for (const codigo of produto.codigos) {
    const c = semAcento(codigo ?? '').trim();
    if (c.length >= 4 && saidaPlana.includes(c) && !nome.includes(c)) {
      problemas.add('código de referência');
    }
  }
  if (saida.includes('R$')) problemas.add('preço');
  return [...problemas];
}
