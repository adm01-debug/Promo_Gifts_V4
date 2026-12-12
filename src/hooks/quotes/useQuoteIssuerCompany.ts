/**
 * useQuoteIssuerCompany — empresa emissora (quem fatura) escolhida no orçamento.
 *
 * DD-133 (decisão do dono, 08/12/2026): a proposta mostra no rodapé a empresa escolhida
 * no orçamento; sem escolha, sai sem CNPJ e sem razão social. Este hook carrega o cadastro
 * (`issuer_companies`), a escolha gravada em `quotes.issuer_company_id` e a grava de volta.
 *
 * Falha de leitura nunca derruba a tela do orçamento: o resultado é "nenhuma empresa" (proposta
 * sem CNPJ) e o erro vai para o logger.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import {
  toProposalIssuer,
  type IssuerCompanyRow,
  type ProposalIssuer,
} from '@/lib/quotes/issuerCompany';

export function useQuoteIssuerCompany(quoteId: string | undefined) {
  const [companies, setCompanies] = useState<IssuerCompanyRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!quoteId) {
      setCompanies([]);
      setSelectedId(null);
      return undefined;
    }
    let cancelled = false;
    setIsLoading(true);
    (async () => {
      try {
        const [companiesRes, quoteRes] = await Promise.all([
          supabase
            .from('issuer_companies')
            .select('id, legal_name, trade_name, cnpj, archived_at')
            .order('sort_order', { ascending: true })
            .order('legal_name', { ascending: true }),
          // rls-allow: lookup por quote_id; RLS valida ownership
          supabase.from('quotes').select('issuer_company_id').eq('id', quoteId).maybeSingle(),
        ]);
        if (cancelled) return;
        if (companiesRes.error) throw companiesRes.error;
        if (quoteRes.error) throw quoteRes.error;
        setCompanies(companiesRes.data ?? []);
        setSelectedId(quoteRes.data?.issuer_company_id ?? null);
      } catch (err) {
        if (cancelled) return;
        logger.error('Falha ao carregar a empresa emissora do orçamento:', err);
        setCompanies([]);
        setSelectedId(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [quoteId]);

  const onChange = useCallback(
    async (nextId: string | null) => {
      if (!quoteId) return;
      const previous = selectedId;
      setSelectedId(nextId);
      setIsSaving(true);
      const { error } = await supabase
        // rls-allow: update por quote_id; RLS valida ownership
        .from('quotes')
        .update({ issuer_company_id: nextId })
        .eq('id', quoteId);
      setIsSaving(false);
      if (error) {
        logger.error('Falha ao gravar a empresa emissora do orçamento:', error);
        setSelectedId(previous);
        toast.error('Não foi possível salvar a empresa que vai faturar', {
          description: 'Tente novamente.',
        });
      }
    },
    [quoteId, selectedId],
  );

  const issuer: ProposalIssuer | null = useMemo(
    () => toProposalIssuer(companies.find((c) => c.id === selectedId)),
    [companies, selectedId],
  );

  return { companies, selectedId, issuer, isLoading, isSaving, onChange };
}
