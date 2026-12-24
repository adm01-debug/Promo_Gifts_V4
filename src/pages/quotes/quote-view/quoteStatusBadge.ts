import { QUOTE_STATUS_CONFIG } from '@/lib/quote-status-config';

interface QuoteStatusBadge {
  label: string;
  variant: 'default' | 'destructive' | 'outline' | 'secondary';
}

export const statusConfig: Record<string, QuoteStatusBadge> = Object.fromEntries(
  Object.entries(QUOTE_STATUS_CONFIG).map(([k, v]): [string, QuoteStatusBadge] => [
    k,
    { label: v.label, variant: v.badgeVariant },
  ]),
);
