/**
 * Horário do "não perturbe". A tela fala em horário de Brasília; o banco compara
 * `profiles.preferences.dnd_start/dnd_end` com o relógio dele, que é UTC.
 */
const BRASILIA = 'America/Sao_Paulo';
const DAY = 24 * 60;

const parse = (value: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

const format = (minutes: number): string => {
  const total = ((minutes % DAY) + DAY) % DAY;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
};

/** Diferença, em minutos, entre o relógio de Brasília e o UTC no instante dado. */
function brasiliaOffset(at: Date): number {
  const local = new Intl.DateTimeFormat('en-GB', {
    timeZone: BRASILIA,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);
  const diff = (parse(local) ?? 0) - (at.getUTCHours() * 60 + at.getUTCMinutes());
  // Fica entre -12h e +12h quando os dois relógios estão em dias diferentes.
  return ((((diff + DAY / 2) % DAY) + DAY) % DAY) - DAY / 2;
}

export function brasiliaToUtc(value: string, at: Date = new Date()): string {
  const minutes = parse(value);
  return minutes === null ? '' : format(minutes - brasiliaOffset(at));
}

export function utcToBrasilia(value: string, at: Date = new Date()): string {
  const minutes = parse(value);
  return minutes === null ? '' : format(minutes + brasiliaOffset(at));
}
