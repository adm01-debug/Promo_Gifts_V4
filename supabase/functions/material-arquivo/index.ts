/**
 * Edge `material-arquivo`: o Zapp busca aqui o arquivo de um envio ao cliente (imagem do
 * Magic Up ou PDF da revista). Servidor a servidor, assinada com a chave própria do Zapp;
 * devolve o arquivo, nunca um endereço. Deploy com verify_jwt = false.
 *
 * POST assinado (kit: x-timestamp + x-webhook-signature) { gifts_envio_id, ref }.
 * Segredo MATERIAL_ARQUIVO_CHAVE_ZAPP (vários por vírgula = rotação); sem ele recusa tudo.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { z } from 'npm:zod@3.23.8';
import { lerSegredos } from '../_shared/promo-tarefas/assinatura.ts';
import { json, lerPostAssinado } from '../_shared/promo-tarefas/http.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';

export const BUCKET = 'envio-cliente';
export const PRAZO_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_ARQUIVOS = 10;
export const MAX_BYTES = 16 * 1024 * 1024;
export const MAX_BYTES_TOTAL = 18 * 1024 * 1024;
const MAX_CORPO = 4096;

const Pedido = z.object({
  gifts_envio_id: z.string().uuid(),
  ref: z.string().min(1).max(500),
});

const Arquivos = z.array(
  z.object({
    ref: z.string(),
    mime: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
    bytes: z.number().int().positive(),
    sha256: z.string(),
  }),
);

export interface EnvioGravado {
  criado_em: string;
  arquivos: unknown;
}

const comeca = (b: Uint8Array, assinatura: number[], de = 0) =>
  assinatura.every((v, i) => b[de + i] === v);

/** Tipo real pelo conteúdo, só entre os quatro que o envio aceita. */
export function tipoPeloConteudo(b: Uint8Array): string | null {
  if (comeca(b, [0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  if (comeca(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (comeca(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (comeca(b, [0x52, 0x49, 0x46, 0x46]) && comeca(b, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
}

async function sha256Hex(dados: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', dados);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function criarHandler(deps: {
  segredos: string[];
  lerEnvio: (id: string) => Promise<EnvioGravado | null>;
  baixar: (caminho: string) => Promise<Uint8Array<ArrayBuffer> | null>;
  agoraMs?: () => number;
}) {
  return async function handler(req: Request): Promise<Response> {
    const requestId = getOrCreateRequestId(req);
    const log = createStructuredLogger({ fn: 'material-arquivo', requestId, req });
    const recusa = (erro: string, status: number) => {
      log.warn('material_arquivo_recusado', { erro });
      return log.respond(json({ erro }, status));
    };

    if (Number(req.headers.get('content-length') ?? 0) > MAX_CORPO) {
      return recusa('corpo_grande', 413);
    }
    const agora = deps.agoraMs?.() ?? Date.now();
    const lido = await lerPostAssinado(req, deps.segredos, agora, 'estrito');
    if ('resposta' in lido) return log.respond(lido.resposta);

    const pedido = Pedido.safeParse(lido.corpo);
    if (!pedido.success) return recusa('pedido_invalido', 422);

    let envio: EnvioGravado | null;
    try {
      envio = await deps.lerEnvio(pedido.data.gifts_envio_id);
    } catch (err) {
      log.error('material_arquivo_leitura', { err });
      return recusa('indisponivel', 503);
    }
    const arquivos = Arquivos.safeParse(envio?.arquivos);
    const arquivo = arquivos.success
      ? arquivos.data.find((a) => a.ref === pedido.data.ref)
      : undefined;
    const prefixo = `gifts:${BUCKET}/`;
    // envio inexistente e referência de outro envio respondem igual
    if (!envio || !arquivos.success || !arquivo || !arquivo.ref.startsWith(prefixo)) {
      return recusa('nao_encontrado', 404);
    }
    if (!(agora - Date.parse(envio.criado_em) <= PRAZO_MS)) return recusa('vencido', 410);

    const total = arquivos.data.reduce((soma, a) => soma + a.bytes, 0);
    if (
      arquivos.data.length > MAX_ARQUIVOS ||
      total > MAX_BYTES_TOTAL ||
      arquivo.bytes > MAX_BYTES
    ) {
      return recusa('acima_do_limite', 413);
    }

    const dados = await deps.baixar(arquivo.ref.slice(prefixo.length));
    if (!dados) return recusa('arquivo_ausente', 404);
    if (dados.byteLength > MAX_BYTES) return recusa('acima_do_limite', 413);
    if (
      dados.byteLength !== arquivo.bytes ||
      tipoPeloConteudo(dados) !== arquivo.mime ||
      (await sha256Hex(dados)) !== arquivo.sha256
    ) {
      return recusa('conteudo_diferente', 409);
    }

    return log.respond(
      new Response(dados, {
        status: 200,
        headers: {
          'content-type': arquivo.mime,
          'content-length': String(dados.byteLength),
          'cache-control': 'no-store',
          'x-arquivo-sha256': arquivo.sha256,
        },
      }),
    );
  };
}

if (import.meta.main) {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );

  Deno.serve(
    criarHandler({
      segredos: lerSegredos(Deno.env.get('MATERIAL_ARQUIVO_CHAVE_ZAPP')),
      lerEnvio: async (id) => {
        const { data, error } = await supabase
          .from('envios_cliente')
          .select('criado_em, arquivos')
          .eq('id', id)
          .maybeSingle();
        if (error) throw new Error(error.code);
        return data;
      },
      baixar: async (caminho) => {
        const { data, error } = await supabase.storage.from(BUCKET).download(caminho);
        return error || !data ? null : new Uint8Array(await data.arrayBuffer());
      },
    }),
  );
}
