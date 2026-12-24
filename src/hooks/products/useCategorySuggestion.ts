/**
 * useCategorySuggestion — "Sugestão de categoria pelo nome" no formulário do produto.
 *
 * O classificador geral (`fn_master_classify_product`) não conhece 6 famílias de produto e erra nelas
 * (medido no banco: "Porta Copo Cortiça" cai em `copos`). Existem classificadores específicos prontos e
 * sem uso: `classify_kit_executivo`, `classify_porta_retrato`, `classify_porta_garrafa`,
 * `classify_porta_whisky`, `classify_porta_copo` e `classify_porta_caneta`. Eles NÃO validam o nome (devolvem
 * sempre a categoria deles), por isso cada um só roda quando o nome casa o regex de gate abaixo, na ordem
 * da lista (kit executivo primeiro: "kit executivo com porta caneta" é kit). Sem gate, vale o classificador
 * geral. Só sugere: quem aplica é a pessoa, no campo Categoria do formulário.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';

export type SpecificClassifier =
  | 'kit_executivo'
  | 'porta_caneta'
  | 'porta_copo'
  | 'porta_garrafa'
  | 'porta_retrato'
  | 'porta_whisky';

interface Gate {
  kind: SpecificClassifier;
  pattern: RegExp;
}

/** Ordem importa: o primeiro gate que casa decide. */
export const CLASSIFIER_GATES: readonly Gate[] = [
  {
    kind: 'kit_executivo',
    pattern: /(KIT|CONJUNTO).*EXECUTIV|EXECUTIV.*KIT/i,
  },
  { kind: 'porta_retrato', pattern: /PORTA.?RETRATO|MOLDURA/i },
  { kind: 'porta_garrafa', pattern: /PORTA.?GARRAFA/i },
  { kind: 'porta_whisky', pattern: /PORTA.?WHISKY|CANTIL/i },
  { kind: 'porta_copo', pattern: /PORTA.?COPO|DESCANSO.?DE.?COPO/i },
  { kind: 'porta_caneta', pattern: /PORTA.?CANETA|ORGANIZADOR/i },
];

export function detectClassifier(name: string): Gate | null {
  return CLASSIFIER_GATES.find((g) => g.pattern.test(name)) ?? null;
}

export type SuggestionConfidence = 'alta' | 'baixa';

export interface CategorySuggestion {
  categoryId: string;
  slug: string | null;
  /** Caminho legível da categoria ("Pai › Filho"), quando o cadastro o traz. */
  label: string;
  origin: SpecificClassifier | 'geral';
  confidence: SuggestionConfidence;
  /** Atributos que o classificador leu do nome, só para mostrar (nunca gravados). */
  details: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

const FLAG_LABELS: Record<string, string> = {
  inclui_caneta: 'caneta',
  inclui_lapiseira: 'lapiseira',
  inclui_caderneta: 'caderneta',
  inclui_agenda: 'agenda',
  inclui_porta_cartao: 'porta-cartão',
  inclui_chaveiro: 'chaveiro',
  inclui_estojo: 'estojo',
  tem_relogio: 'relógio',
  tem_calculadora: 'calculadora',
  tem_bloco: 'bloco',
  tem_calendario: 'calendário',
  tem_gaveta: 'gaveta',
  is_giratorio: 'giratório',
  is_giratoria: 'giratório',
  is_dobravel: 'dobrável',
  tem_kit: 'kit',
  is_kit: 'kit',
};

/** Material que o nome diz de fato (o classificador de cantil assume "Inox" quando o nome é mudo). */
const WHISKY_MATERIAL_IN_NAME = /INOX|A[CÇ]O|ALUM[IÍ]NIO|PL[AÁ]STIC|COURO|VIDRO/i;

/** Junta os campos do retorno (planos ou dentro de `attributes`) em frases curtas. */
export function describeClassification(
  kind: SpecificClassifier,
  raw: Record<string, unknown>,
  name: string,
): { details: string[]; confidence: SuggestionConfidence } {
  const attrs = isRecord(raw.attributes) ? raw.attributes : {};
  const pick = (key: string): unknown => raw[key] ?? attrs[key];
  const details: string[] = [];
  const add = (label: string, value: unknown, suffix = '') => {
    const v = text(value);
    if (v) details.push(`${label}: ${v}${suffix}`);
  };

  let confidence: SuggestionConfidence = 'alta';

  switch (kind) {
    case 'kit_executivo':
      add('peças', pick('qtd_pecas'));
      add('estojo', pick('material_estojo'));
      break;
    case 'porta_retrato':
      add('tipo', pick('tipo'));
      add('foto', pick('tamanho_foto'));
      add('formato', pick('formato'));
      add('fotos', pick('qtd_fotos'));
      add('material', pick('material'));
      break;
    case 'porta_garrafa':
      add('tipo', pick('tipo'));
      add('garrafas', pick('qtd_garrafas'));
      add('material', pick('material'));
      // Sem VINHO nem CERVEJA no nome a função cai em vinho por padrão.
      if (!/VINHO|CERVEJA/i.test(name)) confidence = 'baixa';
      break;
    case 'porta_whisky':
      add('capacidade', pick('capacidade_ml'), ' ml');
      add('tipo', pick('tipo'));
      if (text(pick('material'))) {
        const presumed = !WHISKY_MATERIAL_IN_NAME.test(name);
        add('material', pick('material'), presumed ? ' (presumido)' : '');
      }
      break;
    case 'porta_copo':
      add('material', pick('material'));
      add('unidades', pick('qtd_unidades'));
      break;
    case 'porta_caneta':
      // "PP|PS|PU" soltos dão falso positivo no material (ex.: "PS" em "COPOS"): só texto, nunca aplicado.
      add('material (a conferir)', pick('material'));
      add('formato', pick('formato'));
      break;
  }

  const flags = Object.entries(FLAG_LABELS)
    .filter(([key]) => pick(key) === true)
    .map(([, label]) => label);
  if (flags.length > 0) details.push(`inclui/tem: ${[...new Set(flags)].join(', ')}`);

  return { details, confidence };
}

async function fetchCategoryLabel(
  categoryId: string,
): Promise<{ label: string | null; active: boolean }> {
  const { data, error } = await supabase
    .from('categories')
    .select('name, full_path_readable, is_active')
    .eq('id', categoryId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { label: null, active: false };
  return { label: data.full_path_readable ?? data.name, active: data.is_active };
}

/** Nomes literais em cada ramo (sem despacho dinâmico): o gate check-supabase-reference-catalog só valida literais. */
function callClassifier(kind: SpecificClassifier | null, name: string) {
  const args = { product_name: name };
  switch (kind) {
    case 'kit_executivo':
      return untypedRpc('classify_kit_executivo', args);
    case 'porta_retrato':
      return untypedRpc('classify_porta_retrato', args);
    case 'porta_garrafa':
      return untypedRpc('classify_porta_garrafa', args);
    case 'porta_whisky':
      return untypedRpc('classify_porta_whisky', args);
    case 'porta_copo':
      return untypedRpc('classify_porta_copo', args);
    case 'porta_caneta':
      return untypedRpc('classify_porta_caneta', args);
    case null:
      return untypedRpc('fn_master_classify_product', { p_name: name, p_product_id: null });
  }
}

/** Pede a sugestão ao banco; null = o nome não leva a nenhuma categoria (esconde o chip). */
export async function fetchCategorySuggestion(name: string): Promise<CategorySuggestion | null> {
  const gate = detectClassifier(name);
  const { data, error } = await callClassifier(gate?.kind ?? null, name);
  if (error) throw new Error(error.message);
  if (!isRecord(data)) return null;

  const categoryId = text(data.category_id);
  if (!categoryId || data.detected_type === 'NAO_CLASSIFICADO') return null;

  const category = await fetchCategoryLabel(categoryId);
  if (!category.active || !category.label) return null;

  const generic: { details: string[]; confidence: SuggestionConfidence } = {
    details: [],
    confidence: 'alta',
  };
  const described = gate ? describeClassification(gate.kind, data, name) : generic;
  return {
    categoryId,
    slug: text(data.category_slug),
    label: category.label,
    origin: gate ? gate.kind : 'geral',
    confidence: described.confidence,
    details: described.details,
  };
}

const MIN_NAME_LENGTH = 4;

export function useCategorySuggestion(name: string) {
  const trimmed = name.trim();
  return useQuery({
    queryKey: ['category-suggestion', trimmed.toLowerCase()] as const,
    enabled: trimmed.length >= MIN_NAME_LENGTH,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: () => fetchCategorySuggestion(trimmed),
  });
}
