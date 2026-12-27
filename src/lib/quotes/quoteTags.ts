/**
 * Etiquetas de orçamento em `quotes.tags`. A coluna tem dois formatos: lista de
 * textos (padrão) e objeto de metadados do Montador de Kit, que precisa continuar
 * objeto — nele as etiquetas ficam em `etiquetas`.
 */
import type { Json } from '@/integrations/supabase/types';

export const ETIQUETA_MAXIMA = 30;
export const MAXIMO_DE_ETIQUETAS = 10;

const ehObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function lerEtiquetas(tags: unknown): string[] {
  const lista = ehObjeto(tags) ? tags.etiquetas : tags;
  if (!Array.isArray(lista)) return [];
  return lista.filter((t): t is string => typeof t === 'string' && t.trim() !== '');
}

export function normalizarEtiquetas(etiquetas: string[]): string[] {
  const vistas = new Set<string>();
  return etiquetas
    .map((t) => t.trim().replace(/\s+/g, ' ').slice(0, ETIQUETA_MAXIMA))
    .filter((t) => {
      const chave = t.toLocaleLowerCase('pt-BR');
      if (!chave || vistas.has(chave)) return false;
      vistas.add(chave);
      return true;
    })
    .slice(0, MAXIMO_DE_ETIQUETAS);
}

export function gravarEtiquetas(tags: Json | undefined, etiquetas: string[]): Json {
  const limpas = normalizarEtiquetas(etiquetas);
  return typeof tags === 'object' && tags !== null && !Array.isArray(tags)
    ? { ...tags, etiquetas: limpas }
    : limpas;
}

export function etiquetasEmUso(orcamentos: ReadonlyArray<{ tags?: unknown }>): string[] {
  return [...new Set(orcamentos.flatMap((q) => lerEtiquetas(q.tags)))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );
}
