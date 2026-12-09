/**
 * magazineUserTemplatesService — templates PESSOAIS de revista (tabela `magazine_templates`).
 *
 * O vendedor salva a configuração de uma revista (template base + cores + textos/opções de
 * conteúdo) e reaproveita em revistas novas; pode compartilhar com a organização.
 * Escrita direta é o desenho aceito: as 4 policies (SELECT dono ou compartilhado na org;
 * INSERT/UPDATE/DELETE só do dono) já fazem o controle. Sem migration.
 *
 * Não confundir com `magazine_templates_catalog` (os 12 templates visuais do app).
 */
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import {
  MAGAZINE_CATEGORIES,
  type Magazine,
  type MagazineCategory,
  type MagazineTemplateId,
} from '@/types/magazine';

export const USER_TEMPLATE_NAME_MAX = 120;

export interface MagazineUserTemplate {
  id: string;
  name: string;
  templateId: string;
  ownerId: string;
  organizationId: string | null;
  sharedInOrg: boolean;
  branding: {
    colors?: Partial<Record<'primary' | 'secondary' | 'text', string>>;
    category?: MagazineCategory | null;
  };
  content: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

const nameSchema = z
  .string()
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .min(1, 'Informe um nome para o template.')
      .max(
        USER_TEMPLATE_NAME_MAX,
        `O nome pode ter no máximo ${USER_TEMPLATE_NAME_MAX} caracteres.`,
      ),
  );

const SELECT_COLUMNS =
  'id, name, template_id, owner_id, organization_id, shared_in_org, branding, content_settings, created_at, updated_at';

type Row = {
  id: string;
  name: string;
  template_id: string;
  owner_id: string;
  organization_id: string | null;
  shared_in_org: boolean;
  branding: Json;
  content_settings: Json;
  created_at: string;
  updated_at: string;
};

export class MagazineUserTemplateError extends Error {
  constructor(action: string, detail: string) {
    super(`Não foi possível ${action}: ${detail}`);
    this.name = 'MagazineUserTemplateError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Só o que é estilo/reutilizável: cores e categoria. Identidade do cliente fica de fora. */
export function pickTemplateBranding(branding: unknown): MagazineUserTemplate['branding'] {
  if (!isRecord(branding)) return {};
  const out: MagazineUserTemplate['branding'] = {};
  if (isRecord(branding.colors)) {
    const colors: Partial<Record<'primary' | 'secondary' | 'text', string>> = {};
    for (const key of ['primary', 'secondary', 'text'] as const) {
      const v = branding.colors[key];
      if (typeof v === 'string' && v.length <= 32) colors[key] = v;
    }
    out.colors = colors;
  }
  const category = branding.category;
  if (category === null) out.category = null;
  else if (
    typeof category === 'string' &&
    (MAGAZINE_CATEGORIES as readonly string[]).includes(category)
  ) {
    out.category = category as MagazineCategory;
  }
  return out;
}

/** Descarta chaves internas (`__magazine_import_v2` etc.) e valores não serializáveis. */
export function pickTemplateContent(content: unknown): Record<string, unknown> {
  if (!isRecord(content)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(content)) {
    if (key.startsWith('__')) continue;
    if (typeof value === 'boolean' || typeof value === 'string' || typeof value === 'number') {
      out[key] = value;
    }
  }
  return out;
}

function rowToTemplate(row: Row): MagazineUserTemplate {
  return {
    id: row.id,
    name: row.name,
    templateId: row.template_id,
    ownerId: row.owner_id,
    organizationId: row.organization_id,
    sharedInOrg: row.shared_in_org,
    branding: pickTemplateBranding(row.branding),
    content: pickTemplateContent(row.content_settings),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const magazineUserTemplatesService = {
  /** Meus templates + os compartilhados na organização (a RLS decide o que volta). */
  async list(): Promise<MagazineUserTemplate[]> {
    const { data, error } = await supabase
      .from('magazine_templates')
      .select(SELECT_COLUMNS)
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error) throw new MagazineUserTemplateError('carregar os templates', error.message);
    return ((data ?? []) as Row[]).map(rowToTemplate);
  },

  /** Salva a configuração de uma revista como template pessoal. */
  async createFromMagazine(input: {
    ownerId: string;
    magazine: Pick<Magazine, 'branding' | 'content' | 'organizationId' | 'templateId'>;
    name: string;
    sharedInOrg?: boolean;
  }): Promise<MagazineUserTemplate> {
    const parsed = nameSchema.safeParse(input.name);
    if (!parsed.success) {
      throw new MagazineUserTemplateError(
        'salvar o template',
        parsed.error.issues[0]?.message ?? 'nome inválido.',
      );
    }
    const shared = Boolean(input.sharedInOrg);
    if (shared && !input.magazine.organizationId) {
      throw new MagazineUserTemplateError(
        'compartilhar o template',
        'a revista não pertence a uma organização.',
      );
    }
    const { data, error } = await supabase
      .from('magazine_templates')
      .insert({
        owner_id: input.ownerId,
        organization_id: input.magazine.organizationId ?? null,
        name: parsed.data,
        template_id: input.magazine.templateId as MagazineTemplateId,
        branding: pickTemplateBranding(input.magazine.branding) as Json,
        content_settings: pickTemplateContent(input.magazine.content) as Json,
        shared_in_org: shared,
      })
      .select(SELECT_COLUMNS)
      .single();
    if (error) throw new MagazineUserTemplateError('salvar o template', error.message);
    return rowToTemplate(data as Row);
  },

  async rename(id: string, name: string): Promise<void> {
    const parsed = nameSchema.safeParse(name);
    if (!parsed.success) {
      throw new MagazineUserTemplateError(
        'renomear o template',
        parsed.error.issues[0]?.message ?? 'nome inválido.',
      );
    }
    const { data, error } = await supabase
      .from('magazine_templates')
      .update({ name: parsed.data })
      .eq('id', id)
      .select('id');
    if (error) throw new MagazineUserTemplateError('renomear o template', error.message);
    if (!data || data.length === 0) {
      throw new MagazineUserTemplateError('renomear o template', 'só o dono pode alterar.');
    }
  },

  async setShared(id: string, shared: boolean): Promise<void> {
    const { data, error } = await supabase
      .from('magazine_templates')
      .update({ shared_in_org: shared })
      .eq('id', id)
      .select('id');
    if (error) throw new MagazineUserTemplateError('alterar o compartilhamento', error.message);
    if (!data || data.length === 0) {
      throw new MagazineUserTemplateError('alterar o compartilhamento', 'só o dono pode alterar.');
    }
  },

  async remove(id: string): Promise<void> {
    const { data, error } = await supabase
      .from('magazine_templates')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) throw new MagazineUserTemplateError('excluir o template', error.message);
    if (!data || data.length === 0) {
      throw new MagazineUserTemplateError('excluir o template', 'só o dono pode excluir.');
    }
  },
};
