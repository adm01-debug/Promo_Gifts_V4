import { startOfDay } from 'date-fns';

const VALIDITY_PRESETS = ['1', '3', '7', '15', '30'] as const;

export function syncValidityDaysFromDate(dateStr: string): string {
  try {
    const daysFromNow = Math.round(
      (new Date(dateStr).getTime() - startOfDay(new Date()).getTime()) / (1000 * 60 * 60 * 24),
    );
    return VALIDITY_PRESETS.find((p) => parseInt(p, 10) === daysFromNow) ?? '';
  } catch {
    return '';
  }
}
