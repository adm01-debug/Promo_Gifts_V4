import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/ui';
import type { TablesInsert, TablesUpdate, Json } from '@/integrations/supabase/types';

import { logger } from '@/lib/logger';
// Tipos publicos moram em ./quoteTemplateTypes.ts (ratchet de tamanho de arquivo).
import type {
  CreateTemplateInput,
  QuoteTemplate,
  QuoteTemplateItem,
  QuoteTemplateRow,
} from './quoteTemplateTypes';
import { validateTemplateItems } from './quoteTemplateItemGuard';
import { DEFAULT_QUOTE_VALIDITY_DAYS } from '@/lib/quotes/validity';

export type { CreateTemplateInput, QuoteTemplate, QuoteTemplateItem, QuoteTemplateRow };

const templateSourceRows = new WeakMap<QuoteTemplate, QuoteTemplateRow>();

function transformTemplates(data: QuoteTemplateRow[]): QuoteTemplate[] {
  // Sem `as unknown as` no objeto inteiro: o unico cast que resta e em `items`
  // (jsonb), que preserva o gravado, com o original em `raw_items`.
  const templates: QuoteTemplate[] = (data || []).map((item) => ({
    ...item,
    raw_items: item.items,
    raw_template_data: item.template_data,
    is_default: item.is_default ?? false,
    items: Array.isArray(item.items) ? (item.items as unknown as QuoteTemplateItem[]) : [],
    template_data:
      typeof item.template_data === 'object' && item.template_data !== null
        ? (item.template_data as Record<string, unknown>)
        : {},
    discount_percent: item.discount_percent ?? 0,
    discount_amount: item.discount_amount ?? 0,
    validity_days: item.validity_days ?? DEFAULT_QUOTE_VALIDITY_DAYS,
  }));
  templates.forEach((template, index) => {
    const source = data[index];
    if (source) templateSourceRows.set(template, source);
  });
  return templates;
}

function templateCopyPayload(
  template: QuoteTemplate,
  creatorId: string,
  sellerId: string,
  name: string,
): TablesInsert<'quote_templates'> {
  const source = templateSourceRows.get(template);
  if (!source)
    throw new Error('Dados originais do template indisponíveis. Recarregue antes de copiar.');
  const {
    id: _id,
    created_by: _createdBy,
    created_at: _createdAt,
    updated_at: _updatedAt,
    seller_id: _sellerId,
    name: _name,
    is_default: _isDefault,
    ...data
  } = source;
  return {
    ...structuredClone(data),
    created_by: creatorId,
    seller_id: sellerId,
    name,
    is_default: false,
    // A cópia é um template novo: não herda o contador de uso da origem.
    ...('usage_count' in data ? { usage_count: 0 } : {}),
  };
}

// ============================================
// Hook
// ============================================

export function useQuoteTemplates() {
  const [templates, setTemplates] = useState<QuoteTemplate[]>([]);
  const [allTemplates, setAllTemplates] = useState<QuoteTemplate[]>([]);
  const [sellers, setSellers] = useState<{ id: string; full_name: string | null; email: string }[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // A falha da visão geral não pode esconder os modelos próprios que carregaram.
  const [allError, setAllError] = useState<string | null>(null);
  // Visão de todos os templates/vendedores é de supervisor ou acima (can_view_all_sales,
  // profiles via is_admin_or_above); o nome isAdmin segue exportado para as telas.
  const { user, isSupervisorOrAbove: isAdmin } = useAuth();
  const { toast } = useToast();

  const fetchTemplates = useCallback(async () => {
    if (!user) {
      setTemplates([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { data, error: qErr } = await supabase
        .from('quote_templates')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(200);

      if (qErr) throw new Error(qErr.message);
      setTemplates(transformTemplates(data || []));
    } catch (err) {
      logger.error('Error fetching quote templates:', err);
      setError('Erro ao carregar templates');
    } finally {
      setLoading(false);
    }
  }, [user]);

  const fetchAllTemplates = useCallback(async () => {
    if (!user || !isAdmin) {
      setAllTemplates([]);
      return;
    }

    try {
      setAllError(null);
      const { data, error: qErr } = await supabase
        .from('quote_templates')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(500);

      if (qErr) throw new Error(qErr.message);
      setAllTemplates(transformTemplates(data || []));
    } catch (err) {
      logger.error('Error fetching all templates:', err);
      setAllError('Erro ao carregar templates');
    }
  }, [user, isAdmin]);

  const fetchSellers = useCallback(async () => {
    if (!user || !isAdmin) {
      setSellers([]);
      return;
    }

    try {
      const { data, error: fetchError } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .order('full_name');

      if (fetchError) throw fetchError;

      const sellersWithInfo = (data || [])
        .filter(
          (profile): profile is typeof profile & { user_id: string } => profile.user_id !== null,
        )
        .map((profile) => ({
          id: profile.user_id,
          full_name: profile.full_name,
          email: profile.full_name || 'Vendedor',
        }));

      setSellers(sellersWithInfo);
    } catch (err) {
      logger.error('Error fetching sellers:', err);
    }
  }, [user, isAdmin]);

  const createTemplate = useCallback(
    async (input: CreateTemplateInput) => {
      if (!user) {
        toast({
          title: 'Erro',
          description: 'Você precisa estar logado para criar templates',
          variant: 'destructive',
        });
        return null;
      }

      // GUARD: item invalido nao entra no banco. `items` e jsonb sem contrato, e
      // antes daqui o payload ia com `as unknown as Json`, sem olhar o conteudo
      // — um `unitPrice` string ou `quantity` ausente so aparecia depois, no
      // total do orcamento. Resgatado de
      // salvo/codex-fix-gate1-kit-pdf-types-261109-2252. Aborta ANTES do reset
      // de is_default, para uma gravacao recusada nao deixar o vendedor sem
      // template padrao.
      const validacao = validateTemplateItems(input.items ?? []);
      if (validacao.items_error) {
        setError(validacao.items_error);
        toast({
          title: 'Template não salvo',
          description: validacao.items_error,
          variant: 'destructive',
        });
        return null;
      }

      try {
        if (input.is_default) {
          const resetPayload: TablesUpdate<'quote_templates'> = { is_default: false };
          await supabase
            .from('quote_templates')
            .update(resetPayload)
            .eq('seller_id', user.id)
            .eq('is_default', true);
        }

        const insertPayload: TablesInsert<'quote_templates'> = {
          seller_id: user.id,
          created_by: user.id,
          name: input.name,
          description: input.description || null,
          is_default: input.is_default || false,
          items: structuredClone(input.items ?? []) as unknown as Json,
          template_data: {},
          discount_percent: input.discount_percent || 0,
          discount_amount: input.discount_amount || 0,
          notes: input.notes || null,
          internal_notes: input.internal_notes || null,
          payment_terms: input.payment_terms || null,
          delivery_time: input.delivery_time || null,
          validity_days: input.validity_days || DEFAULT_QUOTE_VALIDITY_DAYS,
        };

        const { data: inserted, error: insErr } = await supabase
          .from('quote_templates')
          .insert(insertPayload)
          .select('*');

        if (insErr) throw new Error(insErr.message);
        if (!inserted?.[0]) throw new Error('O banco não confirmou a gravação do template.');

        toast({
          title: 'Template criado',
          description: `Template "${input.name}" salvo com sucesso`,
        });
        await fetchTemplates();
        // Normaliza igual ao updateTemplate: sem isto o mesmo hook devolvia a row
        // crua do banco aqui e o QuoteTemplate normalizado la, entao `items` saia
        // em duas formas e `seller_id` vinha como string|null.
        return inserted?.[0] ? transformTemplates([inserted[0]])[0] : null;
      } catch (err) {
        logger.error('Error creating template:', err);
        toast({
          title: 'Erro',
          description: 'Não foi possível criar o template',
          variant: 'destructive',
        });
        return null;
      }
    },
    [user, toast, fetchTemplates],
  );

  const updateTemplate = useCallback(
    async (id: string, updates: Partial<CreateTemplateInput>) => {
      if (!user) return null;

      // Mesma guarda do create. So valida quando `items` veio no update: um
      // update que mexe so no nome nao precisa revalidar o que ja esta gravado.
      if (updates.items !== undefined) {
        const validacao = validateTemplateItems(updates.items);
        if (validacao.items_error) {
          setError(validacao.items_error);
          toast({
            title: 'Template não salvo',
            description: validacao.items_error,
            variant: 'destructive',
          });
          return null;
        }
      }

      try {
        const updatePayload: TablesUpdate<'quote_templates'> = {
          ...(updates as TablesUpdate<'quote_templates'>),
          updated_at: new Date().toISOString(),
        };
        if (updates.items) {
          updatePayload.items = structuredClone(updates.items) as unknown as Json;
        }

        const { data: result, error: updErr } = await supabase
          .from('quote_templates')
          .update(updatePayload)
          .eq('id', id)
          .select('*');

        if (updErr) throw new Error(updErr.message);
        if (!result?.[0])
          throw new Error('Nenhum template foi atualizado. Verifique sua permissão de edição.');

        // Só tira o padrão anterior depois que o novo foi aceito pelo banco.
        if (updates.is_default) {
          await supabase
            .from('quote_templates')
            .update({ is_default: false })
            .eq('seller_id', user.id)
            .eq('is_default', true)
            .neq('id', id);
        }

        toast({ title: 'Template atualizado', description: 'Alterações salvas com sucesso' });
        await Promise.all([fetchTemplates(), fetchAllTemplates()]);
        return result?.[0] ? transformTemplates([result[0]])[0] : null;
      } catch (err) {
        logger.error('Error updating template:', err);
        toast({
          title: 'Erro',
          description: 'Não foi possível atualizar o template',
          variant: 'destructive',
        });
        return null;
      }
    },
    [user, toast, fetchTemplates, fetchAllTemplates],
  );

  const deleteTemplate = useCallback(
    async (id: string) => {
      if (!user) return false;

      try {
        const { data: deleted, error: delErr } = await supabase
          .from('quote_templates')
          .delete()
          .eq('id', id)
          .select('id');
        if (delErr) throw new Error(delErr.message);
        if (!deleted?.length)
          throw new Error('Nenhum template foi excluído. Verifique sua permissão de exclusão.');

        toast({ title: 'Template excluído', description: 'Template removido com sucesso' });
        await Promise.all([fetchTemplates(), fetchAllTemplates()]);
        return true;
      } catch (err) {
        logger.error('Error deleting template:', err);
        toast({
          title: 'Erro',
          description: 'Não foi possível excluir o template',
          variant: 'destructive',
        });
        return false;
      }
    },
    [user, toast, fetchTemplates, fetchAllTemplates],
  );

  const setDefaultTemplate = useCallback(
    async (id: string) => {
      return updateTemplate(id, { is_default: true });
    },
    [updateTemplate],
  );

  const duplicateTemplate = useCallback(
    async (id: string) => {
      const template = templates.find((t) => t.id === id);
      if (!template) return null;
      if (!user) {
        toast({
          title: 'Erro',
          description: 'Você precisa estar logado para criar templates',
          variant: 'destructive',
        });
        return null;
      }
      const name = `${template.name} (Cópia)`;
      try {
        const insertPayload = templateCopyPayload(template, user.id, user.id, name);
        const { data: inserted, error: insErr } = await supabase
          .from('quote_templates')
          .insert(insertPayload)
          .select('*');
        if (insErr) throw new Error(insErr.message);
        if (!inserted?.[0]) throw new Error('O banco não confirmou a gravação do template.');
        toast({ title: 'Template criado', description: `Template "${name}" salvo com sucesso` });
        await fetchTemplates();
        return inserted?.[0] || null;
      } catch (err) {
        logger.error('Error creating quote template:', err);
        toast({
          title: 'Erro',
          description: 'Não foi possível criar o template',
          variant: 'destructive',
        });
        return null;
      }
    },
    [templates, user, toast, fetchTemplates],
  );

  const cloneTemplateToSeller = useCallback(
    async (templateId: string, targetSellerId: string) => {
      if (!user || !isAdmin) {
        toast({
          title: 'Erro',
          description: 'Apenas administradores podem clonar templates entre vendedores',
          variant: 'destructive',
        });
        return null;
      }

      const template = allTemplates.find((t) => t.id === templateId);
      if (!template) {
        toast({ title: 'Erro', description: 'Template não encontrado', variant: 'destructive' });
        return null;
      }

      try {
        const insertPayload = templateCopyPayload(
          template,
          user.id,
          targetSellerId,
          `${template.name} (Clonado)`,
        );
        if (targetSellerId !== user.id && insertPayload.is_active !== true) {
          toast({
            title: 'O vendedor não terá acesso à cópia',
            description:
              'O template não está ativo. A política atual permite que somente o autor veja essa cópia. Nenhuma cópia foi criada.',
            variant: 'destructive',
          });
          return null;
        }

        const { data: inserted, error: insErr } = await supabase
          .from('quote_templates')
          .insert(insertPayload)
          .select('*');

        if (insErr) throw new Error(insErr.message);
        if (!inserted?.[0]) throw new Error('O banco não confirmou a gravação do template.');

        const targetSeller = sellers.find((s) => s.id === targetSellerId);
        toast({
          title: 'Template clonado',
          description: `Template "${template.name}" clonado para ${targetSeller?.full_name || 'vendedor'} com sucesso`,
        });

        await fetchAllTemplates();
        return inserted?.[0] || null;
      } catch (err) {
        logger.error('Error cloning template:', err);
        toast({
          title: 'Erro',
          description: 'Não foi possível clonar o template',
          variant: 'destructive',
        });
        return null;
      }
    },
    [user, isAdmin, allTemplates, sellers, toast, fetchAllTemplates],
  );

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  useEffect(() => {
    if (isAdmin) {
      fetchAllTemplates();
      fetchSellers();
    }
  }, [isAdmin, fetchAllTemplates, fetchSellers]);

  return {
    templates,
    allTemplates,
    sellers,
    loading,
    error,
    allError,
    userId: user?.id,
    isAdmin,
    fetchTemplates,
    fetchAllTemplates,
    fetchSellers,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    setDefaultTemplate,
    duplicateTemplate,
    cloneTemplateToSeller,
  };
}
