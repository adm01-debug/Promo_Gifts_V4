import { Mail, Phone, RefreshCw, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useClientContacts } from '@/hooks/crm/useClientContacts';

export function ClientContactsCard({ clientId }: { clientId: string | undefined }) {
  const { data: contacts, isLoading, isError, refetch } = useClientContacts(clientId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4 text-primary" /> Contatos
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading ? (
          <Skeleton className="h-16" />
        ) : isError ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-destructive">
              Não foi possível carregar os contatos.
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1">
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : !contacts?.length ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nenhum contato cadastrado no CRM.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {contacts.map((contact) => (
              <li key={contact.id} className="min-w-0 rounded-md border p-3">
                <p className="truncate text-sm font-medium text-foreground">{contact.name}</p>
                {contact.cargo && (
                  <p className="truncate text-xs text-muted-foreground">{contact.cargo}</p>
                )}
                {contact.email && (
                  <a
                    href={`mailto:${contact.email}`}
                    className="mt-1 flex items-center gap-1.5 truncate text-xs text-primary"
                  >
                    <Mail className="h-3 w-3 shrink-0" />
                    {contact.email}
                  </a>
                )}
                {contact.phone && (
                  <a
                    href={`tel:${contact.phone}`}
                    className="mt-1 flex items-center gap-1.5 text-xs text-primary"
                  >
                    <Phone className="h-3 w-3 shrink-0" />
                    {contact.phone}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
