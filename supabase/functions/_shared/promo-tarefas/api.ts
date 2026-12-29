/**
 * tarefas-api — leitura e mudança das tarefas por outro sistema (ex.: "Minhas
 * tarefas" do Zapp, anexo de tarefas §2.4), sempre por POST assinado:
 *
 *   { "acao": "listar",    "responsavel_id": uuid, "desde_seq": 0 }
 *   { "acao": "atualizar", "tarefa_id": uuid, "versao": 3, "autor_id": uuid,
 *     "patch": { "status": "doing", "prazo": "..." } }
 *
 * Quem decide conflito é a `versao` (versão velha → 409). Campo travado, campo
 * fora da lista e "concluir à mão" uma tarefa que só fecha por evento → 422.
 */
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import type { BancoTarefas } from './banco.ts';
import { json, lerPostAssinado, motivoDoErro, registradorDe, UUID, type LogErro } from './http.ts';
import {
  type CampoInvalido,
  type ErroDeValidacao,
  MENSAGENS,
  mensagemDo,
  STATUS_VALIDACAO,
} from './validacao.ts';

const STATUS_HTTP: Record<string, number> = {
  nao_encontrada: 404,
  versao_desatualizada: 409,
  campo_nao_permitido: 422,
  campo_travado: 422,
  conclusao_por_evento: 422,
  checklist_obrigatorio: 422,
};

/**
 * Um uuid com motivo próprio: `vazio` é texto vazio, não formato errado.
 * O schema só confere o TIPO (texto); o conteúdo é checado no handler, que
 * sabe qual código de recusa corresponde a cada campo.
 */
const Texto = z.string();

/** Chaves da lista fechada: campo desconhecido é recusado como `nao_previsto`. */
export const CAMPOS_DO_PEDIDO = [
  'acao',
  'responsavel_id',
  'desde_seq',
  'tarefa_id',
  'versao',
  'autor_id',
  'patch',
] as const;

export const PedidoApiSchema = z.object({
  acao: z.string(),
  responsavel_id: Texto.optional(),
  // Tolerante por contrato: ausente, negativo ou texto vira 0 (cursor de leitura).
  desde_seq: z.unknown().optional(),
  tarefa_id: Texto.optional(),
  versao: z.number().int().optional(),
  autor_id: Texto.optional(),
  patch: z.record(z.unknown()).optional(),
}); // chave fora do contrato é descartada (o pedido pode carregar `extra`)

interface Recusa {
  codigo: string;
  campo?: string;
  motivo: CampoInvalido['motivo'];
}

function responderRecusa({ codigo, campo, motivo }: Recusa): Response {
  const corpo: ErroDeValidacao = {
    erro: codigo,
    codigo,
    mensagem: MENSAGENS[codigo] ?? mensagemDo(codigo),
    campos: campo
      ? [{ campo, motivo, mensagem: MENSAGENS[codigo] ?? mensagemDo(codigo) }]
      : [],
  };
  return json(corpo as unknown as Record<string, unknown>, STATUS_VALIDACAO);
}

const UUID_VAZIO: Recusa['motivo'] = 'vazio';

/** Confere um campo de texto obrigatório: ausente/null, tipo, vazio, formato. */
function exigirTexto(
  valor: unknown,
  campo: string,
  codigo: string,
  formato: RegExp,
): Recusa | null {
  if (valor === undefined || valor === null) return { codigo, campo, motivo: 'obrigatorio' };
  if (typeof valor !== 'string') return { codigo, campo, motivo: 'tipo_invalido' };
  if (valor === '') return { codigo, campo, motivo: UUID_VAZIO };
  if (!formato.test(valor)) return { codigo, campo, motivo: 'formato_invalido' };
  return null;
}

function motivoDoTexto(valor: unknown, formato: RegExp): CampoInvalido['motivo'] | null {
  if (valor === undefined || valor === null) return 'obrigatorio';
  if (typeof valor !== 'string') return 'tipo_invalido';
  if (valor === '') return 'vazio';
  if (!formato.test(valor)) return 'formato_invalido';
  return null;
}

function motivoDaVersao(valor: unknown): CampoInvalido['motivo'] | null {
  if (valor === undefined || valor === null) return 'obrigatorio';
  if (typeof valor !== 'number') return 'tipo_invalido';
  if (!Number.isInteger(valor)) return 'formato_invalido';
  return null;
}

/**
 * Recusa com todos os campos. O motivo de cada um vem do seu próprio código,
 * para `campos[]` não repetir um texto que não fala daquele campo.
 */
function recusaDeCampos(erros: Array<{ campo: string; motivo: CampoInvalido['motivo']; codigo: string }>): Response {
  const primeiro = erros[0].codigo;
  const corpo: ErroDeValidacao = {
    erro: primeiro,
    codigo: primeiro,
    mensagem: MENSAGENS[primeiro] ?? mensagemDo(primeiro),
    campos: erros.map((e) => ({
      campo: e.campo,
      motivo: e.motivo,
      mensagem: MENSAGENS[e.codigo] ?? mensagemDo(e.codigo),
    })),
  };
  return json(corpo as unknown as Record<string, unknown>, STATUS_VALIDACAO);
}

/** Tipo errado vindo do zod → o formato único de 422, sem repetir o valor recebido. */
function recusaDeSchema(erro: z.ZodError): Response {
  const issue = erro.issues[0];
  const campo = issue?.path.join('.') || 'corpo';
  const motivo: CampoInvalido['motivo'] = issue?.code === 'invalid_type'
    ? (issue.received === 'undefined' || issue.received === 'null' ? 'obrigatorio' : 'tipo_invalido')
    : 'formato_invalido';
  const codigo = CODIGO_DO_CAMPO[campo] ?? 'patch_invalido';
  return responderRecusa({ codigo, campo, motivo });
}

/** Código de recusa próprio de cada campo do pedido. */
const CODIGO_DO_CAMPO: Record<string, string> = {
  acao: 'acao_desconhecida',
  responsavel_id: 'responsavel_id_invalido',
  tarefa_id: 'tarefa_id_invalido',
  autor_id: 'autor_id_invalido',
  versao: 'versao_invalida',
  patch: 'patch_invalido',
};

export function criarHandlerApi(opts: {
  segredos: string[];
  banco: BancoTarefas;
  agoraMs?: () => number;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.());
    if ('resposta' in lido) return lido.resposta;
    const c = lido.corpo;
    try {
      const pedido = PedidoApiSchema.safeParse(c);
      if (!pedido.success) return recusaDeSchema(pedido.error);
      const p = pedido.data;

      // A recusa devolve TODOS os campos errados de uma vez: quem mandou o
      // pedido corrige tudo numa rodada só. O código é o do primeiro campo na
      // ordem em que a API sempre conferiu.
      const erros: Array<{ campo: string; motivo: CampoInvalido['motivo']; codigo: string }> = [];
      const confira = (campo: string, codigo: string, motivo: CampoInvalido['motivo'] | null) => {
        if (motivo) erros.push({ campo, motivo, codigo });
      };

      if (p.acao !== 'listar' && p.acao !== 'atualizar') {
        confira('acao', 'acao_desconhecida', p.acao === '' ? 'vazio' : 'valor_invalido');
        return recusaDeCampos(erros);
      }

      if (p.acao === 'listar') {
        confira('responsavel_id', 'responsavel_id_invalido', motivoDoTexto(p.responsavel_id, UUID));
        if (erros.length) return recusaDeCampos(erros);
        return json({
          ok: true,
          ...(await opts.banco.listar({
            responsavel_id: p.responsavel_id as string,
            desde_seq: typeof p.desde_seq === 'number' && p.desde_seq >= 0 ? p.desde_seq : 0,
          }) as object),
        });
      }

      // atualizar — checa patch e versao antes dos ids, para a ordem de campos
      // sair sempre a mesma, sem depender da ordem do objeto recebido.
      confira('tarefa_id', 'tarefa_id_invalido', motivoDoTexto(p.tarefa_id, UUID));
      confira('autor_id', 'autor_id_invalido', motivoDoTexto(p.autor_id, UUID));
      confira('versao', 'versao_invalida', motivoDaVersao(p.versao));
      confira('patch', 'patch_invalido', p.patch ? null : 'obrigatorio');
      if (erros.length) return recusaDeCampos(erros);
    } catch (erro) {
      registradorDe(opts.logErro)('tarefas-api: falha', String(c.acao), motivoDoErro(erro));
      return json({ erro: 'falha_interna' }, 500);
    }
  };
}
