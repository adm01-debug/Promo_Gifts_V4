/**
 * Datas comemorativas móveis: o banco guarda só o mês (`date_day` nulo), o dia
 * de cada ano sai da regra do calendário.
 */

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** N-ésima ocorrência de um dia da semana no mês (0 = domingo; mês de 1 a 12). */
function nthWeekday(year: number, month: number, weekday: number, nth: number): Date {
  const first = new Date(year, month - 1, 1).getDay();
  return new Date(year, month - 1, 1 + ((weekday - first + 7) % 7) + (nth - 1) * 7);
}

function shiftDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

const RULES: Record<string, (year: number) => Date> = {
  'black-friday': (year) => shiftDays(nthWeekday(year, 11, 4, 4), 1),
  carnaval: (year) => shiftDays(easterSunday(year), -47),
  'dia-maes': (year) => nthWeekday(year, 5, 0, 2),
  'dia-pais': (year) => nthWeekday(year, 8, 0, 2),
  pascoa: easterSunday,
};

/** Próxima ocorrência (hoje inclusive) de uma data móvel; `null` se não há regra. */
export function nextMovableOccurrence(slug: string, today: Date): Date | null {
  const rule = RULES[slug];
  if (!rule) return null;
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const thisYear = rule(base.getFullYear());
  return thisYear.getTime() < base.getTime() ? rule(base.getFullYear() + 1) : thisYear;
}
