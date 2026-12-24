/**
 * useCategoryCopywriting — configuração de copywriting por categoria (`category_copywriting_config`).
 *
 * É o que a edge function `word-magic` lê (RPC `get_copywriting_config`, que sobe a hierarquia da categoria
 * até 10 níveis) para escrever as descrições com IA: tom de voz, personas, ocasiões, SEO, CTAs etc.
 * Até aqui as 39 linhas só entravam por SQL; este hook dá leitura, herança e gravação à tela.
 *
 * Permissão (RLS): leitura authenticated; INSERT/UPDATE `is_admin_or_above`; DELETE só dev, por isso a
 * tela desativa (`is_active = false`) em vez de excluir. Escrita negada pela RLS no UPDATE não dá erro no
 * PostgREST (0 linhas), então toda escrita pede `.select('id')` e 0 linhas vira `CategoryConfigDeniedError`.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isRlsDenialError } from '@/lib/security/rls-denial-logger';

export const TOM_VOZ_VALUES = [
  'premium',
  'economico',
  'sustentavel',
  'inovador',
  'profissional',
  'casual',
] as const;
export type TomVoz = (typeof TOM_VOZ_VALUES)[number];

export const TOM_VOZ_LABELS: Record<TomVoz, string> = {
  premium: 'Premium',
  economico: 'Econômico',
  sustentavel: 'Sustentável',
  inovador: 'Inovador',
  profissional: 'Profissional',
  casual: 'Casual',
};

/** Colunas varchar(5) no banco. */
export const UNIT_MAX_LENGTH = 5;

export const COPYWRITING_LIST_FIELDS = [
  'personas',
  'ocasioes',
  'keywords_seo',
  'ctas',
  'diferenciais',
  'beneficios_emocionais',
  'objecoes_comuns',
] as const;
export type CopywritingListField = (typeof COPYWRITING_LIST_FIELDS)[number];

export interface CopywritingForm {
  tom_voz: TomVoz;
  personas: string[];
  ocasioes: string[];
  keywords_seo: string[];
  ctas: string[];
  diferenciais: string[];
  beneficios_emocionais: string[];
  objecoes_comuns: string[];
  storytelling_template: string;
  unidade_peso: string;
  unidade_capacidade: string;
  unidade_dimensao: string;
  is_active: boolean;
}

export class CategoryConfigDeniedError extends Error {
  constructor() {
    super('Sem permissão para alterar a configuração da categoria (apenas owner/admin).');
    this.name = 'CategoryConfigDeniedError';
  }
}

export function isTomVoz(value: unknown): value is TomVoz {
  return TOM_VOZ_VALUES.some((t) => t === value);
}

export function emptyCopywritingForm(): CopywritingForm {
  return {
    tom_voz: 'profissional',
    personas: [],
    ocasioes: [],
    keywords_seo: [],
    ctas: [],
    diferenciais: [],
    beneficios_emocionais: [],
    objecoes_comuns: [],
    storytelling_template: '',
    unidade_peso: 'g',
    unidade_capacidade: 'ml',
    unidade_dimensao: 'mm',
    is_active: true,
  };
}

/** Tira espaços, descarta vazios e repetidos (sem diferenciar maiúsculas), mantendo a ordem. */
export function normalizeList(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

/** Mensagem de erro de validação (PT-BR) ou null quando o formulário pode ser gravado. */
export function validateCopywritingForm(form: CopywritingForm): string | null {
  if (!isTomVoz(form.tom_voz)) return 'Escolha um tom de voz válido.';
  const units: Array<[string, string]> = [
    ['peso', form.unidade_peso],
    ['capacidade', form.unidade_capacidade],
    ['dimensão', form.unidade_dimensao],
  ];
  for (const [label, value] of units) {
    const trimmed = value.trim();
    if (!trimmed) return `Informe a unidade de ${label}.`;
    if (trimmed.length > UNIT_MAX_LENGTH) {
      return `A unidade de ${label} aceita até ${UNIT_MAX_LENGTH} caracteres.`;
    }
  }
  return null;
}

type CopywritingRow = {
  tom_voz: string | null;
  personas: string[] | null;
  ocasioes: string[] | null;
  keywords_seo: string[] | null;
  ctas: string[] | null;
  diferenciais: string[] | null;
  beneficios_emocionais: string[] | null;
  objecoes_comuns: string[] | null;
  storytelling_template: string | null;
  unidade_peso: string | null;
  unidade_capacidade: string | null;
  unidade_dimensao: string | null;
  is_active: boolean | null;
};

export function rowToForm(row: CopywritingRow): CopywritingForm {
  const base = emptyCopywritingForm();
  return {
    tom_voz: isTomVoz(row.tom_voz) ? row.tom_voz : base.tom_voz,
    personas: row.personas ?? [],
    ocasioes: row.ocasioes ?? [],
    keywords_seo: row.keywords_seo ?? [],
    ctas: row.ctas ?? [],
    diferenciais: row.diferenciais ?? [],
    beneficios_emocionais: row.beneficios_emocionais ?? [],
    objecoes_comuns: row.objecoes_comuns ?? [],
    storytelling_template: row.storytelling_template ?? '',
    unidade_peso: row.unidade_peso ?? base.unidade_peso,
    unidade_capacidade: row.unidade_capacidade ?? base.unidade_capacidade,
    unidade_dimensao: row.unidade_dimensao ?? base.unidade_dimensao,
    is_active: row.is_active ?? true,
  };
}

export function formToPayload(categoryId: string, form: CopywritingForm) {
  return {
    category_id: categoryId,
    tom_voz: form.tom_voz,
    personas: normalizeList(form.personas),
    ocasioes: normalizeList(form.ocasioes),
    keywords_seo: normalizeList(form.keywords_seo),
    ctas: normalizeList(form.ctas),
    diferenciais: normalizeList(form.diferenciais),
    beneficios_emocionais: normalizeList(form.beneficios_emocionais),
    objecoes_comuns: normalizeList(form.objecoes_comuns),
    storytelling_template: form.storytelling_template.trim() || null,
    unidade_peso: form.unidade_peso.trim(),
    unidade_capacidade: form.unidade_capacidade.trim(),
    unidade_dimensao: form.unidade_dimensao.trim(),
    is_active: form.is_active,
  };
}

/** De onde vem a configuração que a IA realmente usa para a categoria. */
export interface ResolvedCopywriting {
  /** Nome da categoria ancestral de onde a config foi herdada; null = a própria categoria. */
  inheritedFrom: string | null;
  /** Nenhuma categoria da cadeia tem config ativa: vale o padrão do banco. */
  isDefault: boolean;
  tomVoz: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseResolvedCopywriting(raw: unknown): ResolvedCopywriting {
  if (!isRecord(raw)) throw new Error('Resposta inesperada de get_copywriting_config.');
  return {
    inheritedFrom: typeof raw.inherited_from === 'string' ? raw.inherited_from : null,
    isDefault: raw.is_default === true,
    tomVoz: typeof raw.tom_voz === 'string' ? raw.tom_voz : null,
  };
}

const KEYS = {
  all: ['category-copywriting'] as const,
  one: (categoryId: string) => ['category-copywriting', 'one', categoryId] as const,
  resolved: (categoryId: string) => ['category-copywriting', 'resolved', categoryId] as const,
  configured: ['category-copywriting', 'configured'] as const,
};

/** Linha de configuração da própria categoria (null = ainda não tem). */
export function useCategoryCopywriting(categoryId: string | null) {
  return useQuery({
    queryKey: KEYS.one(categoryId ?? ''),
    enabled: !!categoryId,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<CopywritingForm | null> => {
      if (!categoryId) return null;
      const { data, error } = await supabase
        .from('category_copywriting_config')
        .select(
          'tom_voz, personas, ocasioes, keywords_seo, ctas, diferenciais, beneficios_emocionais, objecoes_comuns, storytelling_template, unidade_peso, unidade_capacidade, unidade_dimensao, is_active',
        )
        .eq('category_id', categoryId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? rowToForm(data) : null;
    },
  });
}

/** Pré-visualização da herança: o que `word-magic` enxerga ao pedir a config desta categoria. */
export function useResolvedCopywriting(categoryId: string | null) {
  return useQuery({
    queryKey: KEYS.resolved(categoryId ?? ''),
    enabled: !!categoryId,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<ResolvedCopywriting> => {
      if (!categoryId) throw new Error('Categoria não informada.');
      const { data, error } = await supabase.rpc('get_copywriting_config', {
        p_category_id: categoryId,
      });
      if (error) throw new Error(error.message);
      return parseResolvedCopywriting(data);
    },
  });
}

/** IDs das categorias com config ativa: alimenta o selo "Sem copy" na lista. */
export function useCopywritingCategoryIds() {
  return useQuery({
    queryKey: KEYS.configured,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase
        .from('category_copywriting_config')
        .select('category_id')
        .eq('is_active', true);
      if (error) throw new Error(error.message);
      return new Set((data ?? []).map((r) => r.category_id));
    },
  });
}

export function useSaveCategoryCopywriting(categoryId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (form: CopywritingForm): Promise<void> => {
      if (!categoryId) throw new Error('Categoria não informada.');
      const invalid = validateCopywritingForm(form);
      if (invalid) throw new Error(invalid);
      const { data, error } = await supabase
        .from('category_copywriting_config')
        .upsert(formToPayload(categoryId, form), { onConflict: 'category_id' })
        .select('id');
      if (error) {
        if (isRlsDenialError(error)) throw new CategoryConfigDeniedError();
        throw new Error(error.message);
      }
      if (!data || data.length === 0) throw new CategoryConfigDeniedError();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEYS.all }),
  });
}
