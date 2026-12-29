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
import { json, lerPostAssinado, UUID } from './http.ts';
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
 * Forma do pedido aceita pela API. `z.object` remove chaves desconhecidas
 * (o `extra` do pedido não vaza para o banco) e os campos de `atualizar` só
 * são exigidos conforme a `acao`.
 */
export const PedidoApiSchema = z.object({
  acao: z.enum(['listar', 'atualizar']),
  responsavel_id: z.string().regex(UUID).optional(),
  desde_seq: z.number().int().min(0).optional(),
  tarefa_id: z.string().regex(UUID).optional(),
  versao: z.number().int().optional(),
  autor_id: z.string().regex(UUID).optional(),
  patch: z.record(z.unknown()).optional(),
});

const MOTIVO_DO_CODIGO_ZOD: Record<string, CampoInvalido['motivo']> = {
  invalid_type: 'tipo_invalido',
  too_small: 'vazio',
};

/** Traduz o que o zod recusou para o formato único de 422 (sem o valor recebido). */
function recusaDeSchema(erro: z.ZodError, codigoDoCampo: Record<string, string>): Response {
  const campos: CampoInvalido[] = erro.issues.map((i) => {
    const campo = i.path.join('.') || 'corpo';
    const motivo: CampoInvalido['motivo'] = i.code === 'invalid_type'
      ? (i.received === 'undefined' || i.received === 'null' ? 'obrigatorio' : 'tipo_invalido')
      : i.code === 'invalid_enum_value'
      ? 'valor_invalido'
      : (MOTIVO_DO_CODIGO_ZOD[i.code] ?? 'formato_invalido');
    return { campo, motivo, mensagem: mensagemDo(codigoDoCampo[campo] ?? 'patch_invalido') };
  });
  const primeiro = erro.issues[0]?.path.join('.') || 'corpo';
  const codigo = codigoDoCampo[primeiro] ?? 'patch_invalido';
  const corpo: ErroDeValidacao & Record<string, unknown> = {
    erro: codigo,
    codigo,
    mensagem: MENSAGENS[codigo] ?? mensagemDo(codigo),
    campos,
  };
  return json(corpo, STATUS_VALIDACAO);
}

/** Código de recusa próprio de cada campo de `atualizar`. */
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
  logErro?: (...args: unknown[]) => void;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.());
    if ('resposta' in lido) return lido.resposta;
    const c = lido.corpo;
    try {
      const pedido = PedidoApiSchema.safeParse(c);
      if (!pedido.success) {
        return recusaDeSchema(pedido.error, CODIGO_DO_CAMPO);
      }
      const p = pedido.data;

      if (p.acao === 'listar') {
        if (!p.responsavel_id) {
          return recusaDeSchema(
            { issues: [{ code: 'custom', path: ['responsavel_id'] }] } as unknown as z.ZodError,
            CODIGO_DO_CAMPO,
          );
        }
        return json({
          ok: true,
          ...(await opts.banco.listar({
            responsavel_id: p.responsavel_id,
            desde_seq: p.desde_seq ?? 0,
          }) as object),
        });
      }

      // atualizar: os campos abaixo só existem nesta ação
      if (!p.tarefa_id || !p.autor_id || p.versao === undefined || !p.patch) {
        const faltando = !p.tarefa_id ? 'tarefa_id' : !p.autor_id ? 'autor_id' : p.versao === undefined ? 'versao' : 'patch';
        return recusaDeSchema(
          { issues: [{ code: 'custom', path: [faltando] }] } as unknown as z.ZodError,
          CODIGO_DO_CAMPO,
        );
      }
      const r = await opts.banco.atualizar({
        tarefa_id: p.tarefa_id,
        versao: p.versao,
        patch: p.patch,
        autor_id: p.autor_id,
      });
      if (r.ok) return json(r, 200);
      const codigo = r.erro ?? 'falha_interna';
      const corpo: ErroDeValidacao & Record<string, unknown> = {
        erro: codigo,
        codigo,
        mensagem: MENSAGENS[codigo] ?? mensagemDo(codigo),
        campos: (r.campos ?? []) as CampoInvalido[],
      };
      return json(corpo, STATUS_HTTP[codigo] ?? 400);
    } catch (erro) {
      (opts.logErro ?? console.error)('tarefas-api: falha', c.acao, erro);
      return json({ erro: 'falha_interna' }, 500);
    }
  };
}
