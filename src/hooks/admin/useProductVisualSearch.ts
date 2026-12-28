/**
 * Busca de produto por foto (edge function `product-visual-search`).
 *
 * A função está no ar, com credencial ativa no cofre
 * (`integration_credentials`: ROBOFLOW_API_KEY / _WORKSPACE / _MODEL_ID) e
 * nenhuma tela a chamava: o comprador não tinha como partir de uma imagem do
 * cliente e achar o item igual (ou parecido) no catálogo.
 *
 * Fluxo da função: detecta a classe do objeto no Roboflow, procura hash igual
 * (item idêntico), depois similares por palavra-chave, e devolve até 24
 * produtos ordenados — idênticos primeiro.
 *
 * Limites do contrato: imagem em base64 de até 10 MB; 20 buscas por minuto por
 * usuário (bot protection da própria função).
 */
import { useMutation } from '@tanstack/react-query';

<<<<<<< HEAD
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
=======
import { supabase } from '@/integrations/supabase/client';
>>>>>>> 9a43e5ec95 (fix(security): upload de imagem valida a assinatura binaria em todos os pontos)
import { validarImagem } from '@/lib/security/file-validation';

/** Teto do contrato da edge function (`imageBase64.max(10_000_000)`). */
export const MAX_BASE64_CHARS = 10_000_000;

/**
 * Teto do arquivo, em MiB, que cabe nesse contrato: o data URL tem ~4/3 do
 * tamanho do arquivo, então 10M chars ≈ 7,15 MiB. 7,15 MiB vira ~10,0M chars e
 * ainda entra — é o mesmo limite que a mensagem de erro promete. Arredondar
 * para 7 recusaria fotos que a tela aceitava antes.
 */
const MAX_FILE_MB = 7.15;

export type MatchType = 'exact_hash' | 'keyword' | 'visual_similar';

export interface VisualMatch {
  id: string;
  name: string;
  sku: string;
  categoryName: string | null;
  price: number | null;
  images: string[];
  relevance: number;
  matchType: MatchType;
  matchReason: string;
}

export interface VisualSearchResult {
  detectedClass: string;
  confidence: number;
  searchTerms: string[];
  totalCandidates: number;
  products: VisualMatch[];
}

interface RawProduct {
  id?: string;
  name?: string;
  sku?: string;
  category_name?: string | null;
  price?: number | null;
  images?: string[] | null;
  relevance?: number | null;
  match_type?: MatchType;
  match_reason?: string;
}

interface RawResult {
  analysis?: {
    detected_class?: string;
    confidence?: number;
    search_terms?: string[];
  };
  products?: RawProduct[];
  total_candidates?: number;
  error?: string;
  code?: string;
}

/** A função devolve JSON; sem objeto não há o que normalizar. */
function ehObjeto(v: unknown): v is RawResult {
  return typeof v === 'object' && v !== null;
}

/** Rótulo em português para o tipo de correspondência. */
export const MATCH_LABELS: Record<MatchType, string> = {
  exact_hash: 'imagem idêntica',
  visual_similar: 'visualmente parecido',
  keyword: 'por palavra-chave',
};

/** Mensagem de erro já traduzida para o que o usuário pode fazer. */
export function mensagemDeErro(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : String(erro ?? '');
  if (texto.includes('ROBOFLOW_NOT_CONFIGURED')) {
    return 'A busca por imagem não está configurada. Cadastre a chave do Roboflow em Conexões.';
  }
  if (texto.includes('429') || texto.toLowerCase().includes('rate limit')) {
    return 'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.';
  }
  if (texto.includes('401') || texto.includes('403')) {
    return 'Sua sessão não tem permissão para esta busca. Entre de novo.';
  }
  return texto || 'Não foi possível concluir a busca.';
}

/** Lê o arquivo como data URL — o contrato aceita base64 com ou sem prefixo. */
export function lerArquivoComoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });
}

/** Normaliza a resposta da função para o que a tela desenha. */
export function normalizar(raw: RawResult): VisualSearchResult {
  return {
    detectedClass: raw.analysis?.detected_class ?? 'desconhecido',
    confidence: raw.analysis?.confidence ?? 0,
    searchTerms: raw.analysis?.search_terms ?? [],
    totalCandidates: raw.total_candidates ?? 0,
    products: (raw.products ?? []).map((p) => ({
      id: p.id ?? '',
      name: p.name ?? '—',
      sku: p.sku ?? '',
      categoryName: p.category_name ?? null,
      price: p.price ?? null,
      images: p.images ?? [],
      relevance: p.relevance ?? 0,
      matchType: p.match_type ?? 'keyword',
      matchReason: p.match_reason ?? '',
    })),
  };
}

export function useProductVisualSearch() {
  return useMutation({
    mutationKey: ['product-visual-search'],
    mutationFn: async (file: File): Promise<VisualSearchResult> => {
      const { valid, error: erroArquivo } = await validarImagem(file, MAX_FILE_MB);
      if (!valid) throw new Error(erroArquivo || 'Arquivo inválido');

      // Rede de segurança do contrato da função: com MAX_FILE_MB este teto não
      // é alcançado, mas segue aqui caso o limite de arquivo mude.
      const imageBase64 = await lerArquivoComoBase64(file);
      if (imageBase64.length > MAX_BASE64_CHARS) {
        throw new Error('Imagem grande demais (limite ~7,15 MB). Use uma foto menor.');
      }

      // A edge devolve `{ error: … }` em 400 (imagem inválida); sem
      // `preserveErrorData` a mensagem que o comprador precisa ver se perderia.
      const { data, error } = await invokeEdge<RawResult>('product-visual-search', {
        body: { imageBase64 },
        op: 'product-visual-search.buscar',
        preserveErrorData: true,
        timeoutMs: 30_000,
      });

      if (error) throw new Error(error.message);
      const raw: RawResult = ehObjeto(data) ? data : {};
      if (raw.error) throw new Error(raw.code ? `${raw.code}: ${raw.error}` : raw.error);
      return normalizar(raw);
    },
  });
}
