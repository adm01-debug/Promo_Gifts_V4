/**
 * Ciclo do trabalho "nomes": pega um grupo de mesmo nome, pede os complementos, confere e
 * aplica. O teto de gasto e o registro de custo são os mesmos do texto de venda.
 */
import type { Config } from './logic.ts';
import {
  type ConfigNomes,
  corpoDoPedidoNomes,
  lerRespostaNomes,
  montarMensagensNomes,
} from './nomes.ts';
import { decidirGrupo, type Grupo } from './nomes-regras.ts';
import { chamarComReserva, type DepsDeChamada, type Motivo, ORCAMENTO_DE_TEMPO_MS } from './run.ts';

export interface EstadoNomes {
  em: string;
  motivo: Motivo | null;
  trocados: number;
  mantidos: number;
}

export interface StoreNomes {
  config(): Promise<ConfigNomes>;
  fila(lote: number): Promise<Grupo | null>;
  aplicar(
    productId: string,
    nomeEsperado: string,
    nomeNovo: string,
  ): Promise<{ ok: boolean; motivo: string }>;
  /** `falha`: não houve resposta; o produto volta para a fila, no máximo 3 vezes. */
  registrar(productId: string, motivo: string, falha: boolean): Promise<void>;
  saveState(estado: EstadoNomes): Promise<void>;
}

export interface DepsNomes extends DepsDeChamada {
  temChave: boolean;
  nomes: StoreNomes;
  loadConfig(): Promise<Config>;
}

/** `null` = chave geral desligada: nada é lido, gasto nem gravado. */
export async function executarNomes(deps: DepsNomes, inicio: number): Promise<EstadoNomes | null> {
  const ligacao = await deps.nomes.config();
  if (!ligacao.ligado) return null;

  const estado: EstadoNomes = {
    em: deps.agora().toISOString(),
    motivo: null,
    trocados: 0,
    mantidos: 0,
  };
  const encerrar = async (motivo: Motivo | null) => {
    estado.motivo = motivo;
    await deps.nomes.saveState(estado);
    return estado;
  };
  if (!deps.temChave) return await encerrar('sem_chave');

  const config = await deps.loadConfig();
  const vistos = new Set<string>();
  for (let lote = 0; lote < ligacao.lotesPorExecucao; lote++) {
    if (deps.agora().getTime() - inicio > ORCAMENTO_DE_TEMPO_MS) break;
    const grupo = await deps.nomes.fila(ligacao.lote);
    // Grupo repetido na mesma execução quer dizer que o banco não registrou: parar de gastar.
    if (!grupo || grupo.produtos.every((p) => vistos.has(p.id))) break;
    grupo.produtos.forEach((p) => vistos.add(p.id));
    const motivo = await processarGrupo(deps, config, estado, grupo);
    if (motivo) return await encerrar(motivo);
  }
  return await encerrar(null);
}

async function processarGrupo(
  deps: DepsNomes,
  config: Config,
  estado: EstadoNomes,
  grupo: Grupo,
): Promise<Motivo | null> {
  const messages = montarMensagensNomes(grupo);
  const chamada = await chamarComReserva(deps, config, {
    messages,
    corpo: corpoDoPedidoNomes(messages),
    carga: grupo.produtos.every((p) => Date.parse(p.criadoEm) < Date.parse(config.cargaInicialAte))
      ? 'inicial'
      : 'diaria',
    metadata: { job: 'nomes', product_ids: grupo.produtos.map((p) => p.id) },
  });
  if (chamada.tipo === 'parar') return chamada.motivo;

  const falhar = async (razao: string) => {
    for (const p of grupo.produtos) await deps.nomes.registrar(p.id, razao, true);
    return null;
  };
  if (chamada.tipo === 'sem_resposta') return await falhar(chamada.razao);

  const respostas = lerRespostaNomes(chamada.corpo, grupo.produtos.length);
  const inesperado = await chamada.concluir(respostas ? null : 'resposta ilegível');
  if (inesperado) return inesperado;
  if (!respostas) return await falhar('Falha: resposta ilegível');

  const vereditos = decidirGrupo(grupo, respostas);
  try {
    for (const [i, produto] of grupo.produtos.entries()) {
      const veredito = vereditos[i];
      if (!veredito) continue;
      if (!veredito.ok) {
        await deps.nomes.registrar(produto.id, veredito.motivo, false);
        estado.mantidos++;
        continue;
      }
      const feito = await deps.nomes.aplicar(produto.id, produto.nome, veredito.nome);
      if (feito.ok) estado.trocados++;
      // Desligaram no meio da execução: o resto fica para quando ligarem de novo.
      else if (feito.motivo === 'desligado') break;
      // Nome mudado entre a leitura e a gravação volta sozinho para a fila.
      else if (feito.motivo !== 'o nome mudou') {
        await deps.nomes.registrar(produto.id, feito.motivo, false);
        estado.mantidos++;
      }
    }
  } catch {
    return 'falha_ao_gravar';
  }
  return null;
}
