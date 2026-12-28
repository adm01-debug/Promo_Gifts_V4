import { useQuery } from '@tanstack/react-query';
import { selectCrm } from '@/lib/crm-db';
import type { CrmContact, CrmContactEmail, CrmContactPhone } from '@/types/crm';

export interface ClientContact {
  id: string;
  name: string;
  cargo: string | null;
  email: string | null;
  phone: string | null;
}

/** Contatos da empresa no CRM (somente leitura; o dono do dado é o CRM). */
export function useClientContacts(companyId: string | undefined) {
  return useQuery<ClientContact[]>({
    queryKey: ['client-contacts', companyId],
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!companyId) return [];
      const contacts = await selectCrm<CrmContact>('contacts', {
        select: 'id, first_name, last_name, full_name, cargo',
        filters: { company_id: companyId, deleted_at: null },
        orderBy: { column: 'first_name', ascending: true },
        limit: 50,
      });
      if (contacts.length === 0) return [];
      const ids = contacts.map((c) => c.id);
      const [emails, phones] = await Promise.all([
        selectCrm<CrmContactEmail>('contact_emails', {
          filters: { contact_id: { in: ids } },
          select: 'contact_id, email, is_primary',
          limit: 200,
        }),
        selectCrm<CrmContactPhone>('contact_phones', {
          filters: { contact_id: { in: ids } },
          select: 'contact_id, numero, is_primary',
          limit: 200,
        }),
      ]);
      const primaryFirst = <T extends { is_primary: boolean | null }>(rows: T[]) =>
        [...rows].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary));
      const emailRows = primaryFirst(emails);
      const phoneRows = primaryFirst(phones);
      return contacts.map((c) => ({
        id: c.id,
        name: c.full_name || [c.first_name, c.last_name].filter(Boolean).join(' '),
        cargo: c.cargo,
        email: emailRows.find((e) => e.contact_id === c.id)?.email ?? null,
        phone: phoneRows.find((p) => p.contact_id === c.id)?.numero ?? null,
      }));
    },
  });
}
