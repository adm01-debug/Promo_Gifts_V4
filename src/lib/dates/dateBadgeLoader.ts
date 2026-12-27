/**
 * Selo de data comemorativa no cartão: para os produtos na tela, descobre qual
 * data em campanha cada um tem. Os cartões pedem um a um; a consulta sai em lote.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { daysUntil, isInCampaign, mapDate } from '@/hooks/calendar/useCommemorativeCalendar';
import { logger } from '@/lib/logger';

const CHUNK = 200;
const TTL_MS = 30 * 60 * 1000;

type Waiting = Map<string, Array<(label: string | null) => void>>;

let cache = new Map<string, string | null>();
let cachedAt = 0;
let waiting: Waiting = new Map();

/** Datas em campanha hoje, da mais próxima para a mais distante. */
async function campaignDates(today: Date): Promise<Array<{ id: string; name: string }>> {
  const { data, error } = await supabase
    .from('v_commemorative_dates_calendar')
    .select('id,name,slug,date_day,date_month,campaign_start_days,product_count');
  if (error) throw error;
  return (data ?? [])
    .map((row) => mapDate({ ...row, id: row.id ?? undefined, name: row.name ?? undefined }, today))
    .filter((date) => date.productCount > 0 && isInCampaign(date, today))
    .sort((a, b) => (daysUntil(a, today) ?? 0) - (daysUntil(b, today) ?? 0))
    .map(({ id, name }) => ({ id, name }));
}

async function labelsFor(productIds: string[]): Promise<Map<string, string>> {
  const dates = await campaignDates(new Date());
  const labels = new Map<string, string>();
  if (dates.length === 0) return labels;
  const rank = new Map(dates.map((date, index) => [date.id, index]));
  const best = new Map<string, number>();
  for (let i = 0; i < productIds.length; i += CHUNK) {
    const { data, error } = await supabase
      .from('product_commemorative_dates')
      .select('product_id,commemorative_date_id')
      .eq('is_active', true)
      .in('commemorative_date_id', [...rank.keys()])
      .in('product_id', productIds.slice(i, i + CHUNK));
    if (error) throw error;
    for (const link of data ?? []) {
      const index = rank.get(link.commemorative_date_id);
      const current = best.get(link.product_id);
      if (index !== undefined && (current === undefined || index < current)) {
        best.set(link.product_id, index);
      }
    }
  }
  for (const [productId, index] of best) {
    const date = dates[index];
    if (date) labels.set(productId, date.name);
  }
  return labels;
}

async function flush() {
  const batch = waiting;
  waiting = new Map();
  let labels: Map<string, string> | null = null;
  try {
    labels = await labelsFor([...batch.keys()]);
  } catch (error) {
    // Selo é um enfeite: sem a consulta, o cartão fica sem ele e tenta de novo depois.
    logger.warn('[selo de data] consulta indisponível', error);
  }
  for (const [productId, resolvers] of batch) {
    const label = labels?.get(productId) ?? null;
    if (labels) cache.set(productId, label);
    for (const resolve of resolvers) resolve(label);
  }
}

export function loadDateBadge(productId: string): Promise<string | null> {
  if (Date.now() - cachedAt > TTL_MS) {
    cache = new Map();
    cachedAt = Date.now();
  }
  const known = cache.get(productId);
  if (known !== undefined) return Promise.resolve(known);
  return new Promise((resolve) => {
    if (waiting.size === 0) setTimeout(flush, 50);
    waiting.set(productId, [...(waiting.get(productId) ?? []), resolve]);
  });
}

export function clearDateBadgeCache() {
  cache = new Map();
  cachedAt = 0;
}

export function useDateBadge(productId: string): string | null {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setLabel(null);
    loadDateBadge(productId).then(
      (next) => alive && setLabel(next),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [productId]);
  return label;
}
