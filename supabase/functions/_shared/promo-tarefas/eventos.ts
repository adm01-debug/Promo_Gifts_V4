/**
 * Kit de eventos (RB-004): despachante assinado da outbox e recebedor genérico.
 *
 * Envelope único: { evento_id, tipo, versao, origem, ocorrido_em, ids, dados }.
 * `ids` são os identificadores universais da Parte 2.5 (`champions_pedido_id`,
 * `supply_pedido_compra_id`, ...). Toda entrega sai assinada (assinatura.ts) e
 * todo recebedor recusa evento sem assinatura válida.
 */
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { cabecalhosAssinados } from './assinatura.ts';
import { REGISTRO, validarContrato, type Registro, type ResultadoContrato } from './contrato.ts';
import {
  CABECALHO_CONTRATO,
  chaveNomeada,
  camposDaFaltaV2,
  conferirEnvelopeV2,
  correlacaoDe,
  idsSemCorrelacao,
  lerChaves,
  normalizarIds,
  type ModoEnvelope,
} from './envelope.ts';
import type { ModoAssinatura } from './assinatura.ts';
import { json, type LogErro, lerPostAssinado, motivoDoErro, registradorDe, UUID } from './http.ts';
import { avisarDescontinuacao, avisoDoEnvelopeSeTransicao, CABECALHO_DESCONTINUADO, comAvisos } from './versionamento.ts';
import { campo, erroDeValidacao, MENSAGENS, STATUS_VALIDACAO, type ErroDeValidacao, type MotivoDoCampo } from './validacao.ts';

export interface Envelope {
  evento_id: string;
  tipo: string;
  versao?: number;
  origem: string | null;
  ocorrido_em?: string | null;
  ids: Record<string, string>;
  dados: Record<string, unknown>;
  /** Correlação de ponta a ponta (v2). Aceita no topo ou dentro de `ids`. */
  correlacao_id?: string;
  /** Os `ids` exatamente como vieram, apelidos inclusive (uso interno das regras). */
  ids_originais?: Record<string, string>;
}

const TIPO = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/;
const NOME_ID = /^[a-z][a-z0-9]*(_[a-z0-9]+)*_id$/;

/**
 * Contrato do envelope em zod. Normaliza como a checagem manual fazia — `versao`
 * ausente ou nao numerica vira 1, `origem` nao textual vira null, `dados` e `ids`
 * ausentes viram `{}` — e descarta chaves fora do contrato, entao o envelope
 * devolvido tem sempre os mesmos sete campos.
 */
export const EnvelopeSchema = z.object({
  evento_id: z.string().regex(UUID),
  tipo: z.string().regex(TIPO),
  dados: z.unknown()
    .transform((v) => v ?? {})
    .pipe(z.record(z.unknown())),
  ids: z.unknown()
    .transform((v) => v ?? {})
    .pipe(
      z.record(z.string()).superRefine((ids, ctx) => {
        for (const chave of Object.keys(ids)) {
          if (!NOME_ID.test(chave)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: chave });
        }
      }),
    ),
  ocorrido_em: z.unknown()
    .transform((v) => v ?? null)
    .pipe(z.union([z.null(), z.string().refine((s) => !Number.isNaN(Date.parse(s)))])),
  versao: z.unknown().transform((v) => (typeof v === 'number' ? v : 1)),
  origem: z.unknown().transform((v) => (typeof v === 'string' ? v : null)),
  correlacao_id: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)),
});

/** Código de recusa próprio de cada campo do envelope. */
const CODIGO_POR_CAMPO: Record<string, string> = {
  evento_id: 'evento_id_invalido',
  tipo: 'tipo_invalido',
  dados: 'dados_invalidos',
  ids: 'ids_invalidos',
  ocorrido_em: 'ocorrido_em_invalido',
};

/** Motivo da recusa de um uuid: `vazio` é texto vazio, não formato errado. */
function motivoDoUuid(valor: unknown): MotivoDoCampo | null {
  if (valor === undefined || valor === null) return 'obrigatorio';
  if (typeof valor !== 'string') return 'tipo_invalido';
  if (valor === '') return 'vazio';
  if (!UUID.test(valor)) return 'formato_invalido';
  return null;
}

function motivoDoTipo(valor: unknown): MotivoDoCampo | null {
  if (valor === undefined || valor === null) return 'obrigatorio';
  if (typeof valor !== 'string') return 'tipo_invalido';
  if (valor === '') return 'vazio';
  if (!TIPO.test(valor)) return 'formato_invalido';
  return null;
}

/**
 * Lê o corpo recebido e devolve o envelope normalizado, ou a recusa no formato
 * único (422) com TODOS os campos errados. Normaliza como sempre: `dados`/`ids`
 * ausentes viram `{}`, `versao` não numérica vira 1, `origem` não textual vira
 * null, `ocorrido_em` ausente vira null, e chave fora do contrato é descartada.
 *
 * Feito à mão, não em zod: o zod corta no primeiro erro de tipo e quem chamou
 * receberia um campo só — o remetente teria de descobrir os outros um a um.
 */
export function lerEnvelope(
  corpo: Record<string, unknown>,
): { envelope: Envelope } | { recusa: ErroDeValidacao } {
  const erros: Array<{ campo: string; motivo: MotivoDoCampo; codigo: string }> = [];
  const recusa = (nome: string, valor: unknown, motivo: MotivoDoCampo | null) => {
    if (motivo) {
      // `ids.pedido` herda o código do campo `ids`, não um código próprio.
      const raiz = nome.split('.')[0];
      erros.push({ campo: nome, motivo, codigo: CODIGO_POR_CAMPO[raiz] ?? 'envelope_invalido' });
    }
  };

  recusa('evento_id', corpo.evento_id, motivoDoUuid(corpo.evento_id));
  recusa('tipo', corpo.tipo, motivoDoTipo(corpo.tipo));

  const dados = corpo.dados ?? {};
  if (typeof dados !== 'object' || Array.isArray(dados)) {
    recusa('dados', dados, 'tipo_invalido');
  }

  const ids = corpo.ids ?? {};
  if (typeof ids !== 'object' || Array.isArray(ids)) {
    recusa('ids', ids, 'tipo_invalido');
  } else {
    for (const [chave, valor] of Object.entries(ids as Record<string, unknown>)) {
      if (!NOME_ID.test(chave)) recusa(`ids.${chave}`, valor, 'formato_invalido');
      // `null` num id é o campo que o contrato exigia e não veio, não tipo trocado.
      else if (valor === null) recusa(`ids.${chave}`, valor, 'obrigatorio');
      else if (typeof valor !== 'string') recusa(`ids.${chave}`, valor, 'tipo_invalido');
    }
  }

  const quando = corpo.ocorrido_em;
  if (quando !== undefined && quando !== null) {
    if (typeof quando !== 'string') recusa('ocorrido_em', quando, 'tipo_invalido');
    else if (Number.isNaN(Date.parse(quando))) recusa('ocorrido_em', quando, 'formato_invalido');
  }

  if (erros.length > 0) {
    const primeiro = erros[0].codigo;
    return { recusa: erroDeValidacao(primeiro, erros.map((e) => campo(e.campo, e.motivo, MENSAGENS[e.codigo]))) };
  }

  return {
    envelope: {
      evento_id: corpo.evento_id as string,
      tipo: corpo.tipo as string,
      versao: typeof corpo.versao === 'number' ? corpo.versao : 1,
      origem: typeof corpo.origem === 'string' ? corpo.origem : null,
      ocorrido_em: typeof quando === 'string' ? quando : null,
      ids: ids as Record<string, string>,
      ids_originais: ids as Record<string, string>,
      dados: dados as Record<string, unknown>,
      ...(typeof corpo.correlacao_id === 'string' && corpo.correlacao_id.trim()
        ? { correlacao_id: corpo.correlacao_id.trim() }
        : {}),
    },
  };
}

// -----------------------------------------------------------------------------
// Despachante
// -----------------------------------------------------------------------------
export interface EntregaReservada {
  evento_id: string;
  destino: string;
  tentativas: number;
  url: string;
  segredo_env: string;
  /** Nome da chave dentro do segredo (`evento_destinos.nome_chave`). */
  nome_chave?: string;
  envelope: Envelope;
}

export interface FilaDeSaida {
  reservarLote(limite: number): Promise<EntregaReservada[]>;
  finalizar(evento_id: string, destino: string, ok: boolean, erro: string | null): Promise<string | null>;
}

export interface ResumoDespacho {
  entregues: number;
  falhas: number;
  mortos: number;
  detalhes: Array<{ evento_id: string; destino: string; status: string | null; erro?: string; descontinuado?: string }>;
}

/**
 * Entrega um lote: POST assinado do envelope para a URL de cada destino.
 * 2xx = entregue; qualquer outra coisa (inclusive rede/timeout) volta para a fila.
 */
export async function despacharLote(opts: {
  fila: FilaDeSaida;
  /**
   * De onde vem o segredo do destino: env var (sincrono) ou Vault (assincrono).
   * A leitura e feita UMA vez por nome de segredo em cada lote — o Vault nao
   * pode ser chamado 25 vezes por rodada. Falha na leitura vira `sem_segredo`
   * (volta para a fila), nunca entrega sem assinatura.
   */
  segredoDe: (nomeEnv: string) => string | undefined | Promise<string | undefined>;
  fetch?: typeof fetch;
  limite?: number;
  timeoutMs?: number;
  agoraMs?: () => number;
}): Promise<ResumoDespacho> {
  const enviar = opts.fetch ?? fetch;
  const lote = await opts.fila.reservarLote(opts.limite ?? 25);
  const resumo: ResumoDespacho = { entregues: 0, falhas: 0, mortos: 0, detalhes: [] };
  // Um valor por nome (`undefined` = nao achou; a promessa em si ja foi resolvida).
  const cache = new Map<string, string | undefined>();
  const segredoDoDestino = async (nomeEnv: string): Promise<string | undefined> => {
    if (!cache.has(nomeEnv)) {
      let valor: string | undefined;
      try {
        valor = await Promise.resolve(opts.segredoDe(nomeEnv));
      } catch {
        // Sem segredo legivel: undefined, e o lote trata como sem_segredo.
        valor = undefined;
      }
      cache.set(nomeEnv, typeof valor === 'string' ? valor : undefined);
    }
    return cache.get(nomeEnv);
  };
  for (const e of lote) {
    let ok = false;
    let erro: string | null = null;
    let descontinuado: string | undefined;
    const chaves = lerChaves(await segredoDoDestino(e.segredo_env));
    const segredo = chaveNomeada(chaves, e.nome_chave);
    if (Object.keys(chaves).length === 0) {
      erro = `sem_segredo:${e.segredo_env}`;
    } else if (!segredo) {
      // O segredo existe, mas não tem a chave desse nome: rotação pela metade.
      erro = `sem_chave:${e.segredo_env}#${e.nome_chave}`;
    } else {
      const corpo = JSON.stringify(e.envelope);
      try {
        const res = await enviar(e.url, {
          method: 'POST',
          headers: {
            ...await cabecalhosAssinados(segredo, corpo, opts.agoraMs?.() ?? Date.now()),
            // Informativo (log do destino). Não assinado: ninguém confere.
            [CABECALHO_CONTRATO]: `${e.envelope.tipo}@${e.envelope.versao ?? 1}`,
          },
          body: corpo,
          signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
        });
        ok = res.status >= 200 && res.status < 300;
        if (ok) {
          await res.body?.cancel();
          // O recebedor avisa no 2xx que a versão está saindo: o remetente precisa
          // ver isso no resumo do lote, não só no log da edge.
          const saida = res.headers.get(CABECALHO_DESCONTINUADO);
          if (saida) descontinuado = saida;
        } else {
          // O CORPO da resposta é o motivo (ex.: {"erro":"assinatura_invalida"}).
          // Sem ele a fila para e o porquê fica só no log da edge, que ninguém lê.
          const resposta = (await res.text().catch(() => '')).replace(/\s+/g, ' ').trim();
          erro = resposta ? `http_${res.status}:${resposta}` : `http_${res.status}`;
        }
      } catch (falha) {
        erro = `rede:${(falha as Error)?.message ?? String(falha)}`;
      }
    }
    const status = await opts.fila.finalizar(e.evento_id, e.destino, ok, erro);
    if (ok) resumo.entregues++;
    else if (status === 'morto') resumo.mortos++;
    else resumo.falhas++;
    resumo.detalhes.push({
      evento_id: e.evento_id,
      destino: e.destino,
      status,
      ...(erro ? { erro } : {}),
      ...(descontinuado ? { descontinuado } : {}),
    });
  }
  return resumo;
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Handler do despachante (chamado pelo cron com `x-cron-secret`). */
export function criarHandlerDespachante(opts: {
  segredoCron: string | undefined;
  /**
   * Confere o token no banco (Vault) quando ele não bate na env var. Ausente =
   * só env var vale. Rejeição (banco fora do ar) conta como não autorizado.
   */
  validarCron?: (token: string) => Promise<boolean>;
  fila: FilaDeSaida;
  segredoDe: (nomeEnv: string) => string | undefined | Promise<string | undefined>;
  fetch?: typeof fetch;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== 'POST') return json({ erro: 'metodo_nao_permitido' }, 405);
    const token = req.headers.get('x-cron-secret') ?? '';
    // Nada configurado (nem env, nem banco): 500 sem_segredo. O 500 grita no
    // monitoramento; 401 ficaria parecendo "senha errada" para sempre.
    if (!opts.segredoCron && !opts.validarCron) return json({ erro: 'sem_segredo' }, 500);
    // Env var primeiro (barato, sem rede). Só pergunta ao banco quando o token
    // não bate na env e há banco configurado — header vazio nunca vai ao banco.
    let autorizado = !!opts.segredoCron && iguais(token, opts.segredoCron);
    if (!autorizado && token && opts.validarCron) {
      try {
        autorizado = await opts.validarCron(token);
      } catch {
        // Banco fora do ar: fail-closed. 401, nunca abre o despachante.
        autorizado = false;
      }
    }
    if (!autorizado) return json({ erro: 'nao_autorizado' }, 401);
    try {
      return json({ ok: true, ...(await despacharLote({ fila: opts.fila, segredoDe: opts.segredoDe, fetch: opts.fetch })) });
    } catch (erro) {
      registradorDe(opts.logErro)('eventos-despachante: falha', motivoDoErro(erro));
      return json({ erro: 'falha_interna' }, 500);
    }
  };
}

// -----------------------------------------------------------------------------
// Recebedor genérico
// -----------------------------------------------------------------------------
export interface CaixaDeEntrada {
  /** true = novo; false = repetido. */
  receber(envelope: Envelope): Promise<boolean>;
}

/**
 * Quanto o recebedor cobra do contrato registrado (contratos/registro.json):
 * `off` nada (como antes desta etapa), `avisar` registra no log e aceita,
 * `exigir` recusa com 422. Vem de PROMO_EVENTOS_CONTRATO.
 */
export type ModoContrato = 'off' | 'avisar' | 'exigir';

export function lerModoContrato(valor: string | undefined): ModoContrato {
  return valor === 'avisar' || valor === 'exigir' ? valor : 'off';
}

/**
 * Cobra o contrato registrado do envelope. Devolve a resposta 422 quando o modo
 * não deixa passar, e nada quando passa (ou quando só se avisa).
 * A correlação é metadado do envelope, não id de negócio: fica fora da conferência.
 */
export function conferirContratoDoEnvelope(opts: {
  envelope: Envelope;
  modo: ModoContrato;
  registro?: Registro;
  logErro?: (...args: unknown[]) => void;
  /** Prefixo da linha de log; padrão `eventos-inbox`. */
  edge?: string;
}): Response | null {
  const edge = opts.edge ?? 'eventos-inbox';
  if (opts.modo === 'off') return null;
  const e = opts.envelope;
  const log = registradorDe(opts.logErro);
  const registro = opts.registro ?? REGISTRO;
  const versao = e.versao ?? 1;
  let conferencia: ResultadoContrato | null = null;
  try {
    conferencia = validarContrato(e.tipo, versao, { ids: idsSemCorrelacao(e.ids), dados: e.dados }, registro);
  } catch {
    if (opts.modo !== 'exigir') {
      log(`${edge}: contrato_nao_registrado`, e.tipo, versao, e.evento_id);
      return null;
    }
    // O campo é o que o remetente errou: tipo novo ou versão nova do mesmo tipo.
    const campoErrado = registro.eventos.some((r) => r.tipo === e.tipo)
      ? campo('versao', 'valor_invalido', `nenhum contrato para ${e.tipo} v${versao}`)
      : campo('tipo', 'valor_invalido', `tipo ${e.tipo} sem contrato`);
    return json(
      erroDeValidacao('contrato_nao_registrado', [campoErrado], { tipo: e.tipo, versao }) as unknown as Record<string, unknown>,
      STATUS_VALIDACAO,
    );
  }
  if (conferencia.ok) return null;
  if (opts.modo !== 'exigir') {
    log(`${edge}: contrato_invalido`, e.tipo, e.evento_id, conferencia.erros.join(' | '));
    return null;
  }
  // A recusa também carrega o aviso: quem ainda manda a versão que sai precisa
  // saber para onde migrar, mesmo quando o corpo já vinha errado.
  return avisarDescontinuacao({
    res: json(
      erroDeValidacao(
        'contrato_invalido',
        conferencia.campos.map((c) => campo(c.campo, c.motivo)),
        { tipo: e.tipo, versao, detalhes: conferencia.erros },
      ) as unknown as Record<string, unknown>,
      STATUS_VALIDACAO,
    ),
    tipo: e.tipo,
    versao,
    registro,
    logErro: opts.logErro,
    edge,
  });
}

export function criarHandlerRecebedor(opts: {
  segredos: string[];
  caixa: CaixaDeEntrada;
  modoContrato?: ModoContrato;
  modoEnvelope?: ModoEnvelope;
  /** PROMO_EVENTOS_SUNSET_V1: data prometida para o envelope v1 sair (aviso `Sunset`). */
  sunsetEnvelopeV1?: string;
  /** 'transicao' aceita também quem assina só o corpo, sem carimbo; padrão 'estrito'. */
  modoAssinatura?: ModoAssinatura;
  agoraMs?: () => number;
  logErro?: (...args: unknown[]) => void;
  /** Registro de contratos; padrão o gerado (`contratos.gerado.ts`). */
  registro?: Registro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.(), opts.modoAssinatura);
    if ('resposta' in lido) return lido.resposta;
    const r = lerEnvelope(lido.corpo);
    if ('recusa' in r) return json(r.recusa as unknown as Record<string, unknown>, STATUS_VALIDACAO);
    // Apelidos: aceita o nome curto do contrato antigo e grava o universal.
    r.envelope.ids = normalizarIds(r.envelope.ids);
    const correlacao = correlacaoDe(r.envelope);
    if ((opts.modoEnvelope ?? 'v1') === 'v2') {
      const falta = conferirEnvelopeV2({ corpo: lido.corpo, ids: r.envelope.ids, correlacao_id: correlacao });
      if (falta) {
        return json(
          erroDeValidacao(falta, camposDaFaltaV2(falta, lido.corpo, correlacao)) as unknown as Record<string, unknown>,
          STATUS_VALIDACAO,
        );
      }
    }
    const conferido = conferirContratoDoEnvelope({
      envelope: r.envelope,
      modo: opts.modoContrato ?? 'off',
      registro: opts.registro,
      logErro: opts.logErro,
    });
    if (conferido) return conferido;
    if (correlacao) r.envelope.ids = { ...r.envelope.ids, correlacao_id: correlacao };
    const avisoEnvelope = avisoDoEnvelopeSeTransicao(opts, correlacao);
    if (avisoEnvelope) registradorDe(opts.logErro)('eventos-inbox: descontinuado envelope@1', r.envelope.tipo, r.envelope.versao ?? 1);

    try {
      const novo = await opts.caixa.receber(r.envelope);
      return avisarDescontinuacao({
        res: json({ ok: true, repetido: !novo }),
        tipo: r.envelope.tipo,
        versao: r.envelope.versao ?? 1,
        registro: opts.registro,
        logErro: opts.logErro,
        edge: 'eventos-inbox',
        avisosExtras: avisoEnvelope ? [avisoEnvelope] : [],
      });
    } catch (erro) {
      registradorDe(opts.logErro)('eventos-inbox: falha', r.envelope.tipo, r.envelope.evento_id, motivoDoErro(erro));
      return json({ erro: 'falha_ao_receber' }, 500);
    }
  };
}

// -----------------------------------------------------------------------------
// Sobre o supabase-js do sistema (service_role, só na edge)
// -----------------------------------------------------------------------------
export interface ClienteRpcEventos {
  // deno-lint-ignore no-explicit-any
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: any }>;
}

export function criarFilaSupabase(cliente: ClienteRpcEventos): FilaDeSaida {
  return {
    async reservarLote(limite) {
      const { data, error } = await cliente.rpc('eventos_reservar_lote', { p_limite: limite });
      if (error) throw error;
      return (data ?? []) as EntregaReservada[];
    },
    async finalizar(evento_id, destino, ok, erro) {
      const { data, error } = await cliente.rpc('eventos_finalizar', {
        p_evento_id: evento_id, p_destino: destino, p_ok: ok, p_erro: erro,
      });
      if (error) throw error;
      return (data ?? null) as string | null;
    },
  };
}

export function criarCaixaSupabase(cliente: ClienteRpcEventos): CaixaDeEntrada {
  return {
    async receber(e) {
      const { data, error } = await cliente.rpc('eventos_receber', {
        p_evento_id: e.evento_id, p_tipo: e.tipo, p_origem: e.origem,
        p_ocorrido_em: e.ocorrido_em ?? null, p_ids: e.ids, p_dados: e.dados,
      });
      if (error) throw error;
      return data === true;
    },
  };
}
