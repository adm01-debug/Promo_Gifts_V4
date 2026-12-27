/**
 * Ponto ÚNICO de saída do "Enviar ao cliente". O Gifts não manda nada ao cliente: registra o
 * pedido, o Champions repassa ao Zapp e o mensagem.status do Zapp diz o que saiu.
 *
 * Imagem e revista saem como material.preparado; orçamento entrega o PDF ao Champions e só
 * depois pede o orcamento.enviado (ordem do contrato).
 */
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { logger } from '@/lib/logger';
import { untypedRpc } from '@/lib/supabase-untyped';
import {
  BUCKET_ENVIO,
  type CanalEnvio,
  conferirArquivo,
  MAX_BYTES_PDF_ORCAMENTO,
  nomeSeguro,
  type TipoMaterial,
} from './regras';

/**
 * O kit de eventos do Gifts ainda não tem `material.preparado` (chega na 0.23.4). O teste
 * compara esta chave com o catálogo do kit: quando a cópia chegar, ele manda virar.
 */
export const KIT_TEM_MATERIAL_PREPARADO: boolean = false;

export const AVISO_NAO_LIBERADO =
  'Envio ainda não liberado. O que você preencheu continua aqui para enviar depois.';
export const AVISO_INDISPONIVEL = 'Envio ainda não disponível.';

const AVISOS: Record<string, string> = {
  arquivo_invalido: 'O arquivo não foi aceito. Confira o tipo e o tamanho.',
  arquivo_nao_encontrado: 'O arquivo não chegou ao servidor. Tente de novo.',
  arquivos_grandes: 'Os arquivos juntos passam de 18 MB, o limite do envio.',
  contato_obrigatorio: 'Escolha o contato do cliente.',
  envio_nao_liberado: AVISO_NAO_LIBERADO,
  material_nao_encontrado: 'Só o dono do material e supervisor ou acima podem enviar.',
  orcamento_nao_encontrado: 'Só o dono do material e supervisor ou acima podem enviar.',
  sem_empresa: 'O orçamento não tem a empresa do cadastro. Vincule a empresa e tente de novo.',
  vendedor_sem_cadastro:
    'Seu usuário não está ligado ao cadastro de colaboradores. Peça o vínculo à administração.',
};
const AVISO_GENERICO = 'Não foi possível pedir o envio. Tente de novo.';

export interface PedidoEnvio {
  /** Um por intenção de envio: repetir o mesmo não envia duas vezes. */
  envioId: string;
  tipo: TipoMaterial;
  materialId: string;
  empresaId: string;
  contatoId: string;
  canais: CanalEnvio[];
  cadencia: { id: string; nome: string } | null;
  titulo: string;
  mensagem: string;
  /** Como o cliente vê o arquivo, sem a extensão. */
  nomeArquivo: string;
  arquivo: () => Promise<Blob>;
}

export type ResultadoEnvio = { ok: true } | { ok: false; aviso: string };

const falha = (aviso: string): ResultadoEnvio => ({ ok: false, aviso });

/** Banco sem a tabela ou a função do envio: não é erro de quem está na tela. */
function faltaNoBanco(erro: { code?: string; message?: string }): boolean {
  return (
    erro.code === 'PGRST202' ||
    erro.code === '42883' ||
    erro.code === '42P01' ||
    /bucket not found/i.test(erro.message ?? '')
  );
}

const Situacoes = z.array(
  z.object({
    envio_id: z.string(),
    singu_contato_id: z.string(),
    criado_em: z.string(),
    canais: z.array(
      z.object({
        canal: z.enum(['email', 'whatsapp']),
        situacao: z.enum(['a_caminho', 'enviado', 'falhou']),
        motivo_codigo: z.string().nullable(),
      }),
    ),
  }),
);
export type EnvioRegistrado = z.infer<typeof Situacoes>[number];

/** Pedidos já feitos deste material; `null` enquanto o banco não tem onde registrá-los. */
export async function listarEnvios(
  tipo: TipoMaterial,
  materialId: string,
): Promise<EnvioRegistrado[] | null> {
  const { data, error } = await untypedRpc('listar_envios_cliente', {
    p_tipo: tipo,
    p_material_id: materialId,
  });
  if (error) {
    if (faltaNoBanco(error)) return null;
    throw new Error(error.message);
  }
  return Situacoes.parse(data ?? []);
}

const Registro = z.object({ ok: z.boolean(), motivo: z.string().optional() });

async function registrar(
  pedido: PedidoEnvio,
  extra: { p_arquivos?: unknown[]; p_simular?: boolean },
): Promise<ResultadoEnvio> {
  const { data, error } = await untypedRpc('registrar_envio_cliente', {
    p_envio_id: pedido.envioId,
    p_tipo: pedido.tipo,
    p_material_id: pedido.materialId,
    p_empresa: pedido.empresaId,
    p_contato: pedido.contatoId,
    p_canais: pedido.canais,
    p_cadencia_id: pedido.cadencia?.id ?? null,
    p_cadencia_nome: pedido.cadencia?.nome ?? null,
    p_titulo: pedido.titulo,
    p_mensagem: pedido.mensagem,
    ...extra,
  });
  if (error) {
    if (faltaNoBanco(error)) return falha(AVISO_INDISPONIVEL);
    logger.warn('registrar_envio_cliente recusou', { code: error.code, message: error.message });
    // as travas do envio do orçamento (validade, situação) respondem com hint e texto pronto
    return falha(AVISOS[error.message] ?? (error.hint ? error.message : AVISO_GENERICO));
  }
  const lido = Registro.safeParse(data);
  if (!lido.success) return falha(AVISO_GENERICO);
  return lido.data.ok ? { ok: true } : falha(AVISOS[lido.data.motivo ?? ''] ?? AVISO_GENERICO);
}

async function sha256Hex(dados: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', dados);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Imagem do Magic Up e revista passam pelo mesmo caminho. */
async function emitirMaterial(pedido: PedidoEnvio): Promise<ResultadoEnvio> {
  const arquivo = await conferirArquivo(await pedido.arquivo(), pedido.tipo);
  if (!arquivo.ok) return falha(arquivo.aviso);
  const { data: sessao } = await supabase.auth.getSession();
  const userId = sessao.session?.user.id;
  if (!userId) return falha('Sua sessão expirou. Entre de novo.');

  const sha256 = await sha256Hex(arquivo.dados);
  const nome = `${sha256.slice(0, 12)}-${nomeSeguro(pedido.nomeArquivo)}.${arquivo.extensao}`;
  const caminho = `${userId}/${pedido.envioId}/${nome}`;
  const { error } = await supabase.storage
    .from(BUCKET_ENVIO)
    .upload(caminho, new Blob([arquivo.dados], { type: arquivo.mime }), {
      contentType: arquivo.mime,
    });
  // o nome leva o resumo do conteúdo: "já existe" é o mesmo arquivo de uma tentativa anterior
  if (error && !/already exists|duplicate/i.test(error.message)) {
    if (faltaNoBanco(error)) return falha(AVISO_INDISPONIVEL);
    logger.warn('upload do arquivo de envio falhou', { message: error.message });
    return falha('Não foi possível guardar o arquivo. Tente de novo.');
  }

  return registrar(pedido, {
    p_arquivos: [
      {
        ref: `gifts:${BUCKET_ENVIO}/${caminho}`,
        nome: `${pedido.nomeArquivo.slice(0, 190)}.${arquivo.extensao}`,
        mime: arquivo.mime,
        bytes: arquivo.dados.byteLength,
        sha256,
      },
    ],
  });
}

function base64(dados: Uint8Array): string {
  let binario = '';
  for (let i = 0; i < dados.length; i += 0x8000) {
    binario += String.fromCharCode(...dados.subarray(i, i + 0x8000));
  }
  return btoa(binario);
}

/**
 * O PDF vai ao Champions ANTES do pedido de envio. A sonda confirma que a função de cópia
 * já leva o PDF: sem isso, nada é entregue nem marcado como enviado.
 */
async function emitirOrcamento(pedido: PedidoEnvio): Promise<ResultadoEnvio> {
  const sonda = await invokeEdge<{ aceita_pdf?: boolean }>('quote-sync-promo-champions', {
    body: { sonda: 'pdf' },
  });
  if (sonda.error && sonda.error.status !== 400) return falha(AVISO_GENERICO);
  if (sonda.data?.aceita_pdf !== true) return falha(AVISO_NAO_LIBERADO);

  // as mesmas travas do envio (validade, desconto, liberação) antes de entregar o PDF
  const simulado = await registrar(pedido, { p_simular: true });
  if (!simulado.ok) return simulado;

  const arquivo = await conferirArquivo(await pedido.arquivo(), 'orcamento');
  if (!arquivo.ok) return falha(arquivo.aviso);
  if (arquivo.dados.byteLength > MAX_BYTES_PDF_ORCAMENTO) {
    return falha('O PDF do orçamento passa de 10 MB, o limite do Champions.');
  }
  const copia = await invokeEdge<{ ok?: boolean }>('quote-sync-promo-champions', {
    body: { quote_id: pedido.materialId, pdf_base64: base64(arquivo.dados) },
    timeoutMs: 30_000,
    maxRetries: 0,
  });
  if (copia.error || copia.data?.ok !== true) {
    return falha('O Champions não recebeu o PDF. Nada foi enviado: tente de novo.');
  }
  return registrar(pedido, {});
}

export async function emitirEnvio(
  pedido: PedidoEnvio,
  { kitTemMaterial = KIT_TEM_MATERIAL_PREPARADO }: { kitTemMaterial?: boolean } = {},
): Promise<ResultadoEnvio> {
  try {
    if (pedido.tipo === 'orcamento') return await emitirOrcamento(pedido);
    if (!kitTemMaterial) return falha(AVISO_NAO_LIBERADO);
    return await emitirMaterial(pedido);
  } catch (err) {
    logger.error('envio ao cliente falhou', { err });
    return falha(AVISO_GENERICO);
  }
}
