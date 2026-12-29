/**
 * Cadastro das datas comemorativas (`commemorative_dates`): criar, editar,
 * duplicar e desativar. Excluir não existe de propósito. Escrita só admin (RLS).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { slugify } from '@/lib/crm/ramos-catalogo';
import { sanitizeError } from '@/lib/security/sanitize-error';

const ADMIN_KEY = ['calendario-comemorativo', 'cadastro'] as const;

const ADMIN_SELECT =
  'id,name,slug,description,date_day,date_month,is_fixed_date,variable_date_rule,category,' +
  'icon_name,color_hex,image_url,banner_url,is_active,is_featured,campaign_start_days';

export interface DateForm {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  day: string;
  month: string;
  isFixed: boolean;
  variableRule: string;
  category: string;
  iconName: string;
  colorHex: string;
  imageUrl: string;
  bannerUrl: string;
  campaignStartDays: string;
  isFeatured: boolean;
  isActive: boolean;
}

export const EMPTY_DATE_FORM: DateForm = {
  id: null,
  name: '',
  slug: '',
  description: '',
  day: '',
  month: '',
  isFixed: true,
  variableRule: '',
  category: 'geral',
  iconName: '',
  colorHex: '#8b5cf6',
  imageUrl: '',
  bannerUrl: '',
  campaignStartDays: '30',
  isFeatured: false,
  isActive: true,
};

export interface AdminDateRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  date_day: number | null;
  date_month: number | null;
  is_fixed_date: boolean | null;
  variable_date_rule: string | null;
  category: string | null;
  icon_name: string | null;
  color_hex: string | null;
  image_url: string | null;
  banner_url: string | null;
  is_active: boolean | null;
  is_featured: boolean | null;
  campaign_start_days: number | null;
}

export function toDateForm(row: AdminDateRow): DateForm {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    day: row.date_day?.toString() ?? '',
    month: row.date_month?.toString() ?? '',
    isFixed: row.is_fixed_date !== false,
    variableRule: row.variable_date_rule ?? '',
    category: row.category ?? 'geral',
    iconName: row.icon_name ?? '',
    colorHex: row.color_hex ?? '#8b5cf6',
    imageUrl: row.image_url ?? '',
    bannerUrl: row.banner_url ?? '',
    campaignStartDays: row.campaign_start_days?.toString() ?? '',
    isFeatured: row.is_featured === true,
    isActive: row.is_active !== false,
  };
}

export function duplicateDateForm(row: AdminDateRow): DateForm {
  return { ...toDateForm(row), id: null, name: `${row.name} (cópia)`, slug: '' };
}

/** Primeiro problema do formulário, ou `null` se pode salvar. */
export function validateDateForm(form: DateForm): string | null {
  if (!form.name.trim()) return 'Informe o nome da data.';
  const month = Number(form.month);
  if (!Number.isInteger(month) || month < 1 || month > 12) return 'Informe o mês (1 a 12).';
  if (form.isFixed) {
    const day = Number(form.day);
    // Ano bissexto como referência: 29/02 é uma data válida.
    const lastDay = new Date(2028, month, 0).getDate();
    if (!Number.isInteger(day) || day < 1 || day > lastDay) return 'Informe um dia válido.';
  }
  const lead = Number(form.campaignStartDays || '0');
  if (!Number.isInteger(lead) || lead < 0) return 'A antecedência precisa ser um número de dias.';
  return null;
}

export function toDatePayload(form: DateForm) {
  const text = (value: string) => value.trim() || null;
  return {
    name: form.name.trim(),
    description: text(form.description),
    date_day: form.isFixed ? Number(form.day) : null,
    date_month: Number(form.month),
    is_fixed_date: form.isFixed,
    variable_date_rule: form.isFixed ? null : text(form.variableRule),
    category: form.category,
    icon_name: text(form.iconName),
    color_hex: text(form.colorHex),
    image_url: text(form.imageUrl),
    banner_url: text(form.bannerUrl),
    campaign_start_days: form.campaignStartDays ? Number(form.campaignStartDays) : null,
    is_featured: form.isFeatured,
    is_active: form.isActive,
  };
}

export function useAdminDates(enabled: boolean) {
  return useQuery({
    queryKey: ADMIN_KEY,
    enabled,
    queryFn: async (): Promise<AdminDateRow[]> => {
      const { data, error } = await supabase
        .from('commemorative_dates')
        .select(ADMIN_SELECT)
        .order('date_month', { ascending: true })
        .order('date_day', { ascending: true })
        .returns<AdminDateRow[]>();
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSaveDate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (form: DateForm) => {
      const payload = toDatePayload(form);
      // O identificador só é definido na criação: trocá-lo quebraria links salvos.
      const write = form.id
        ? supabase.from('commemorative_dates').update(payload).eq('id', form.id)
        : supabase
            .from('commemorative_dates')
            .insert({ ...payload, slug: slugify(form.slug || form.name) });
      const { data, error } = await write.select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Alteração não aplicada: só o administrador edita datas.');
    },
    onSuccess: () => {
      toast.success('Data salva');
      queryClient.invalidateQueries({ queryKey: ['calendario-comemorativo'] });
      queryClient.invalidateQueries({ queryKey: ['commemorative-curation'] });
      queryClient.invalidateQueries({ queryKey: ['commemorative-dates'] });
    },
    onError: (error: unknown, form) => {
      // Hoje o banco só deixa ler datas ativas, o que também barra a desativação.
      toast.error(form.isActive ? 'Não foi possível salvar a data' : 'Não foi possível desativar', {
        description: sanitizeError(error),
      });
    },
  });
}
