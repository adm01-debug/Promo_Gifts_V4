import { describe, expect, it } from 'vitest';
import { daysUntil, isInCampaign, mapDate } from '@/hooks/calendar/useCommemorativeCalendar';
import { nextMovableOccurrence } from '../movableDates';
import { withMovableDates } from '../withMovableDates';

const ymd = (d: Date | null) => (d ? [d.getFullYear(), d.getMonth() + 1, d.getDate()] : null);

describe('nextMovableOccurrence', () => {
  it('calcula as cinco datas móveis de 2027', () => {
    const hoje = new Date(2027, 0, 1);
    expect(ymd(nextMovableOccurrence('carnaval', hoje))).toEqual([2027, 2, 9]);
    expect(ymd(nextMovableOccurrence('pascoa', hoje))).toEqual([2027, 3, 28]);
    expect(ymd(nextMovableOccurrence('dia-maes', hoje))).toEqual([2027, 5, 9]);
    expect(ymd(nextMovableOccurrence('dia-pais', hoje))).toEqual([2027, 8, 8]);
    expect(ymd(nextMovableOccurrence('black-friday', hoje))).toEqual([2027, 11, 26]);
  });

  it('vale no próprio dia e passa para o ano seguinte depois dele', () => {
    expect(ymd(nextMovableOccurrence('dia-maes', new Date(2027, 4, 9, 23)))).toEqual([2027, 5, 9]);
    expect(ymd(nextMovableOccurrence('dia-maes', new Date(2027, 4, 10)))).toEqual([2028, 5, 14]);
  });

  it('não inventa data para quem não tem regra', () => {
    expect(nextMovableOccurrence('natal', new Date(2027, 0, 1))).toBeNull();
  });
});

describe('datas móveis no calendário', () => {
  it('ganham contagem, data escrita e entram em campanha', () => {
    const hoje = new Date(2027, 3, 20);
    const maes = mapDate(
      { slug: 'dia-maes', date_month: 5, date_day: null, campaign_start_days: 30 },
      hoje,
    );

    expect(maes.formattedDate).toBe('09/05');
    expect(daysUntil(maes, hoje)).toBe(19);
    expect(isInCampaign(maes, hoje)).toBe(true);
  });

  it('completam a contagem que o banco não devolve', () => {
    const datas = [
      { slug: 'dia-maes', days_until: null },
      { slug: 'natal', days_until: 5 },
    ];

    expect(withMovableDates(datas, new Date(2027, 4, 1)).map((d) => d.days_until)).toEqual([8, 5]);
  });
});
