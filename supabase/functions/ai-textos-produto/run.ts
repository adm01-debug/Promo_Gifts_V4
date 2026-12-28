/**
 * Um ciclo da geração automática: confere pausa e tetos, pega um lote da fila,
 * gera, confere e grava. O acesso ao banco e ao provedor entra por `Deps`.
 */
import {
  type Carga,
  type Config,
  conferirTexto,
  corpoDoPedido,
  custoUsd,
  dadosDoProduto,
  type GastoRow,
  lerResposta,
  type Mensagem,
  MODEL,
  montarMensagens,
  piorCusto,
  precoDoModelo,
  somarGasto,
  type TextoGerado,
  usoDaResposta,
} from './logic.ts';

export interface ItemFila {
  id: string;
  productId: string;
  tipo: string;
  /** Já inclui a tentativa feita ao retirar da fila. */
  tentativas: number;
  maxTentativas: number;
  criadoEm: string;
  ultimoErro: string | null;
}

export interface Produto {
  id: string;
  nome: string;
  titulo: string | null;
  descricao: string | null;
  resumo: string | null;
  travados: string[];
  sku: string | null;
  referencia: string | null;
}

export interface Lancamento {
  status: 'error' | 'pending' | 'success';
  custo: number;
  entrada: number;
  saida: number;
  duracaoMs: number | null;
  erro: string | null;
  metadata: Record<string, unknown>;
}

export interface Gravacao {
  titulo: string;
  descricao: string;
  resumo: string;
  entrada: number;
  saida: number;
  duracaoMs: number;
}

export interface Estado {
  em: string;
  motivo: Motivo | null;
  gravados: number;
  recusados: number;
  sem_acao: number;
  teto_diario_usd: number;
  teto_carga_inicial_usd: number;
}

export interface Store {
  loadConfig(): Promise<Config>;
  saveState(estado: Estado): Promise<void>;
  gastos(): Promise<GastoRow[]>;
  dequeue(lote: number): Promise<ItemFila[]>;
  produtos(ids: string[]): Promise<Produto[]>;
  contexto(
    productId: string,
  ): Promise<{ ctx: Record<string, unknown>; config: Record<string, unknown> }>;
  devolver(item: ItemFila): Promise<void>;
  marcar(item: ItemFila, status: 'pending' | 'skipped', motivo: string): Promise<void>;
  registrar(lancamento: Lancamento): Promise<string>;
  atualizar(id: string, lancamento: Lancamento): Promise<void>;
  gravar(item: ItemFila, gravacao: Gravacao): Promise<void>;
}

export interface Deps {
  store: Store;
  agora(): Date;
  temChave: boolean;
  chamar(corpo: unknown): Promise<Response>;
}

export type Motivo =
  | 'chave_invalida'
  | 'falha_ao_gravar'
  | 'limite_do_provedor'
  | 'modelo_inesperado'
  | 'pausado'
  | 'pedido_recusado'
  | 'provedor_indisponivel'
  | 'sem_chave'
  | 'sem_preco'
  | 'sem_saldo'
  | 'teto_carga_inicial'
  | 'teto_diario';

/** Tempo depois do qual não se começa outra chamada. */
export const ORCAMENTO_DE_TEMPO_MS = 90_000;

const PREFIXO_RECUSA = 'Texto recusado';

const semTexto = (v: string | null): boolean => !v || !v.trim();

/** Só o que está vazio e destravado é escrito; o resto fica como está. */
export function camposAEscrever(item: ItemFila, produto: Produto) {
  const pode = (campo: string, atual: string | null) =>
    (item.tipo === 'all' || item.tipo === campo) &&
    semTexto(atual) &&
    !produto.travados.includes(campo);
  return {
    titulo: pode('ai_title', produto.titulo),
    descricao: pode('ai_description', produto.descricao),
    resumo: pode('ai_summary', produto.resumo),
  };
}

function motivoDoStatus(status: number, corpo: string): Motivo | null {
  if (status === 401 || status === 403) return 'chave_invalida';
  if (status === 402) return 'sem_saldo';
  if (status === 429) return 'limite_do_provedor';
  if (status >= 500) return 'provedor_indisponivel';
  // Conteúdo recusado é problema daquele produto; o resto do 4xx vale para todos.
  return /content exists risk/i.test(corpo) ? null : 'pedido_recusado';
}

const ehEstouroDeTempo = (e: unknown): boolean =>
  e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError');

export async function executarLote(deps: Deps): Promise<Estado> {
  const { store } = deps;
  const inicio = deps.agora().getTime();
  const config = await store.loadConfig();
  const estado: Estado = {
    em: deps.agora().toISOString(),
    motivo: null,
    gravados: 0,
    recusados: 0,
    sem_acao: 0,
    teto_diario_usd: config.tetoDiarioUsd,
    teto_carga_inicial_usd: config.tetoCargaInicialUsd,
  };
  const encerrar = async (motivo: Motivo | null): Promise<Estado> => {
    estado.motivo = motivo;
    await store.saveState(estado);
    return estado;
  };

  if (config.pausado) return await encerrar('pausado');
  if (!precoDoModelo(MODEL, deps.agora(), config.precoFixo, true))
    return await encerrar('sem_preco');
  if (!deps.temChave) return await encerrar('sem_chave');
  if (somarGasto(await store.gastos(), deps.agora()).hoje >= config.tetoDiarioUsd) {
    return await encerrar('teto_diario');
  }

  const pendentes = await store.dequeue(config.lote);
  let motivo: Motivo | null = null;
  try {
    const produtos = new Map(
      (await store.produtos(pendentes.map((i) => i.productId))).map((p) => [p.id, p]),
    );
    while (pendentes.length > 0 && !motivo) {
      if (deps.agora().getTime() - inicio > ORCAMENTO_DE_TEMPO_MS) break;
      const item = pendentes[0];
      if (!item) break;
      motivo = await processar(deps, config, estado, item, produtos.get(item.productId));
      // Na falha de gravação o item já foi marcado; nos outros motivos ele volta para a fila.
      if (!motivo || motivo === 'falha_ao_gravar') pendentes.shift();
    }
  } finally {
    // O que não chegou a ser tentado volta sem gastar tentativa.
    for (const item of pendentes) await store.devolver(item);
  }
  return await encerrar(motivo);
}

export interface Pedido {
  messages: Mensagem[];
  corpo: unknown;
  carga: Carga;
  metadata: Record<string, unknown>;
}

export type Chamada =
  | { tipo: 'parar'; motivo: Motivo }
  | { tipo: 'sem_resposta'; razao: string }
  | {
      tipo: 'respondida';
      corpo: unknown;
      entrada: number;
      saida: number;
      duracaoMs(): number;
      /** Fecha o registro de custo; devolve o motivo quando o lote deve parar. */
      concluir(erro: string | null): Promise<Motivo | null>;
    };

export type DepsDeChamada = Pick<Deps, 'agora' | 'chamar'> & {
  store: Pick<Store, 'atualizar' | 'gastos' | 'registrar'>;
};

/** Uma chamada ao modelo dentro dos tetos, com o gasto registrado. Vale para todo trabalho. */
export async function chamarComReserva(
  deps: DepsDeChamada,
  config: Config,
  pedido: Pedido,
): Promise<Chamada> {
  const { store } = deps;
  const precoMaximo = precoDoModelo(MODEL, deps.agora(), config.precoFixo, true);
  if (!precoMaximo) return { tipo: 'parar', motivo: 'sem_preco' };
  const reserva = piorCusto(pedido.messages, precoMaximo);

  const { carga } = pedido;
  const gasto = somarGasto(await store.gastos(), deps.agora());
  if (gasto.hoje + reserva > config.tetoDiarioUsd) return { tipo: 'parar', motivo: 'teto_diario' };
  if (carga === 'inicial' && gasto.inicial + reserva > config.tetoCargaInicialUsd) {
    return { tipo: 'parar', motivo: 'teto_carga_inicial' };
  }

  // O gasto é reservado antes da chamada: se a função morrer no meio, o teto continua valendo.
  const lancamento: Lancamento = {
    status: 'pending',
    custo: reserva,
    entrada: 0,
    saida: 0,
    duracaoMs: null,
    erro: null,
    metadata: { carga, ...pedido.metadata },
  };
  const registro = await store.registrar(lancamento);
  const comecou = deps.agora().getTime();
  const duracaoMs = () => deps.agora().getTime() - comecou;
  const fechar = (mudanca: Partial<Lancamento>) =>
    store.atualizar(registro, { ...lancamento, duracaoMs: duracaoMs(), ...mudanca });

  let resposta: Response;
  try {
    resposta = await deps.chamar(pedido.corpo);
  } catch (e) {
    if (ehEstouroDeTempo(e)) {
      // Pode ter sido cobrado: a reserva fica como custo.
      await fechar({ status: 'error', erro: 'tempo esgotado' });
      return { tipo: 'sem_resposta', razao: 'Falha: o provedor não respondeu a tempo' };
    }
    await fechar({ status: 'error', custo: 0, erro: 'sem resposta do provedor' });
    return { tipo: 'parar', motivo: 'provedor_indisponivel' };
  }

  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => '');
    await fechar({ status: 'error', custo: 0, erro: `HTTP ${resposta.status}` });
    const motivo = motivoDoStatus(resposta.status, corpo);
    return motivo
      ? { tipo: 'parar', motivo }
      : { tipo: 'sem_resposta', razao: 'Falha: conteúdo recusado' };
  }

  const corpo: unknown = await resposta.json().catch(() => null);
  const uso = usoDaResposta(corpo);
  const precoDaHora = precoDoModelo(MODEL, deps.agora(), config.precoFixo);
  const custo = uso && precoDaHora ? custoUsd(uso, precoDaHora) : reserva;
  const entrada = uso ? uso.entrada + uso.entradaCache : 0;
  const saida = uso?.saida ?? 0;
  const servido: unknown = typeof corpo === 'object' && corpo ? Reflect.get(corpo, 'model') : null;
  return {
    tipo: 'respondida',
    corpo,
    entrada,
    saida,
    duracaoMs,
    async concluir(erro) {
      await fechar({ status: erro ? 'error' : 'success', custo, entrada, saida, erro });
      return typeof servido === 'string' && !servido.toLowerCase().includes('flash')
        ? 'modelo_inesperado'
        : null;
    },
  };
}

/** Devolve o motivo para interromper o lote; `null` = item resolvido. */
async function processar(
  deps: Deps,
  config: Config,
  estado: Estado,
  item: ItemFila,
  produto: Produto | undefined,
): Promise<Motivo | null> {
  const { store } = deps;
  const semAcao = async (razao: string) => {
    estado.sem_acao++;
    await store.marcar(item, 'skipped', `Sem ação: ${razao}`);
    return null;
  };
  const falhar = async (razao: string) => {
    estado.recusados++;
    const desistir = item.tentativas >= item.maxTentativas;
    await store.marcar(
      item,
      desistir ? 'skipped' : 'pending',
      desistir ? `Desistiu após ${item.tentativas} tentativas. ${razao}` : razao,
    );
    return null;
  };

  if (!produto) return await semAcao('produto inativo ou removido');
  const campos = camposAEscrever(item, produto);
  if (!campos.titulo && !campos.descricao && !campos.resumo) {
    return await semAcao('os textos já existem ou estão travados');
  }

  let dados: { ctx: Record<string, unknown>; config: Record<string, unknown> };
  try {
    dados = await store.contexto(item.productId);
  } catch (e) {
    return await falhar(`Falha: ${e instanceof Error ? e.message : 'contexto indisponível'}`);
  }

  const anterior = item.ultimoErro?.startsWith(PREFIXO_RECUSA) ? item.ultimoErro : null;
  const messages = montarMensagens(dados.ctx, dados.config, anterior);
  const chamada = await chamarComReserva(deps, config, {
    messages,
    corpo: corpoDoPedido(messages),
    carga: Date.parse(item.criadoEm) < Date.parse(config.cargaInicialAte) ? 'inicial' : 'diaria',
    metadata: { product_id: item.productId, queue_id: item.id },
  });
  if (chamada.tipo === 'parar') return chamada.motivo;
  if (chamada.tipo === 'sem_resposta') return await falhar(chamada.razao);
  const { entrada, saida } = chamada;
  const lida = lerResposta(chamada.corpo);
  const inesperado = await chamada.concluir(lida.ok ? null : lida.motivo);
  if (inesperado) return inesperado;
  if (!lida.ok) return await falhar(`${PREFIXO_RECUSA}: ${lida.motivo}`);

  const problemas = conferirTexto(lida.texto, dadosDoProduto(dados.ctx, dados.config), {
    nome: produto.nome,
    codigos: [produto.sku, produto.referencia],
  });
  if (problemas.length > 0) {
    return await falhar(`${PREFIXO_RECUSA}: sem base nos dados: ${problemas.join(', ')}`);
  }

  const gerado: TextoGerado = lida.texto;
  try {
    // Texto vazio faz a função do banco manter o que já existe no campo.
    await store.gravar(item, {
      titulo: campos.titulo ? gerado.titulo : '',
      descricao: campos.descricao ? gerado.descricao : '',
      resumo: campos.resumo ? gerado.resumo : '',
      entrada,
      saida,
      duracaoMs: chamada.duracaoMs(),
    });
  } catch (e) {
    await falhar(`Falha ao gravar: ${e instanceof Error ? e.message : 'erro do banco'}`);
    // Se o banco não grava, continuar só gastaria dinheiro.
    return 'falha_ao_gravar';
  }
  estado.gravados++;
  return null;
}
