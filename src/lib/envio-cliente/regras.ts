/** Regras do "Enviar ao cliente": o que o contrato aceita e como a tela descreve cada caso. */

export type CanalEnvio = 'email' | 'whatsapp';
export type SituacaoCanal = 'a_caminho' | 'enviado' | 'falhou';
export type TipoMaterial = 'imagem_magic_up' | 'orcamento' | 'revista';

export const BUCKET_ENVIO = 'envio-cliente';
/** Limite por arquivo do contrato (o do WhatsApp no Zapp). */
export const MAX_BYTES_ARQUIVO = 16 * 1024 * 1024;
export const MAX_MENSAGEM = 1000;
/** A porta do Champions que recebe o PDF do orçamento ignora, sem avisar, o que passa disto. */
export const MAX_BYTES_PDF_ORCAMENTO = 10 * 1024 * 1024;

export const NOME_CANAL: Record<CanalEnvio, string> = { email: 'E-mail', whatsapp: 'WhatsApp' };

export const NOME_SITUACAO: Record<SituacaoCanal, string> = {
  a_caminho: 'a caminho',
  enviado: 'enviado',
  falhou: 'falhou',
};

const MOTIVOS: Record<string, string> = {
  bloqueado: 'o cliente bloqueou o contato',
  caixa_cheia: 'caixa de e-mail cheia',
  canal_desligado: 'canal ainda não ligado',
  contato_sem_canal: 'contato sem canal',
  destino_invalido: 'número ou endereço inválido',
  erro_do_provedor: 'falha no serviço de envio',
  sem_consentimento: 'o cliente não autorizou receber',
};

export function motivoEmPortugues(codigo: string | null | undefined, canal: CanalEnvio): string {
  if (codigo === 'vendedor_sem_conta') {
    return canal === 'email' ? 'vendedor sem conta de e-mail' : 'vendedor sem WhatsApp ligado';
  }
  return (codigo && MOTIVOS[codigo]) || 'motivo não informado';
}

/** Por que o canal não pode ser marcado agora; `null` = pode. */
export function impedimentoDoCanal(
  canal: CanalEnvio,
  contato: { email: string | null; phone: string | null } | undefined,
  doVendedor: Array<{ canal: CanalEnvio; pronto: boolean; falta?: string }> | null | undefined,
): string | null {
  if (contato && !(canal === 'email' ? contato.email : contato.phone)) return 'contato sem canal';
  const situacao = doVendedor?.find((c) => c.canal === canal);
  if (situacao && !situacao.pronto)
    return motivoEmPortugues(situacao.falta ?? 'canal_desligado', canal);
  return null;
}

export type MimeEnvio = 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';

const EXTENSAO: Record<MimeEnvio, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const comeca = (b: Uint8Array, assinatura: number[], de = 0) =>
  assinatura.every((v, i) => b[de + i] === v);

/** Tipo real pelo conteúdo, nunca pelo nome ou pelo que o navegador declarou. */
export function tipoPeloConteudo(b: Uint8Array): MimeEnvio | null {
  if (comeca(b, [0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  if (comeca(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (comeca(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (comeca(b, [0x52, 0x49, 0x46, 0x46]) && comeca(b, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
}

export type ArquivoConferido =
  | { ok: true; dados: Uint8Array<ArrayBuffer>; mime: MimeEnvio; extensao: string }
  | { ok: false; aviso: string };

/** Confere tamanho e conteúdo; revista e orçamento só saem em PDF, o Magic Up só em imagem. */
export async function conferirArquivo(
  arquivo: Blob,
  tipo: TipoMaterial,
): Promise<ArquivoConferido> {
  if (arquivo.size === 0) return { ok: false, aviso: 'O arquivo está vazio.' };
  if (arquivo.size > MAX_BYTES_ARQUIVO) {
    return { ok: false, aviso: 'O arquivo passa de 16 MB, o limite do envio.' };
  }
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  const mime = tipoPeloConteudo(dados);
  const querPdf = tipo !== 'imagem_magic_up';
  if (!mime || (mime === 'application/pdf') !== querPdf) {
    return {
      ok: false,
      aviso: querPdf ? 'O arquivo não é um PDF.' : 'O arquivo não é uma imagem PNG, JPEG ou WebP.',
    };
  }
  return { ok: true, dados, mime, extensao: EXTENSAO[mime] };
}

/** Nome que o caminho do contrato aceita (letras sem acento, números, ponto, hífen). */
export function nomeSeguro(nome: string): string {
  const limpo = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return limpo || 'arquivo';
}

export function mensagemPadrao(tipo: TipoMaterial, titulo: string): string {
  const abertura =
    tipo === 'revista'
      ? `Segue a revista "${titulo}" com a seleção que preparei para você.`
      : 'Segue a imagem que preparei para você.';
  return `Olá! ${abertura} Qualquer dúvida, estou à disposição.`;
}
