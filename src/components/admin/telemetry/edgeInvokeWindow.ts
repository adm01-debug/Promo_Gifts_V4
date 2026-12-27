import { useState } from 'react';

export const WINDOW_OPTIONS = [
  { value: 60_000, label: '1min' },
  { value: 5 * 60_000, label: '5min' },
  { value: 15 * 60_000, label: '15min' },
  { value: 60 * 60_000, label: '1h' },
] as const;

export type WindowMs = (typeof WINDOW_OPTIONS)[number]['value'];

const STORAGE_KEY = 'telemetry:edge-invoke-window';

function stored(): WindowMs {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return WINDOW_OPTIONS.find((o) => o.value === value)?.value ?? 5 * 60_000;
  } catch {
    return 5 * 60_000;
  }
}

/** Janela do painel, lembrada entre visitas. */
export function useEdgeInvokeWindow(): [WindowMs, (next: WindowMs) => void] {
  const [windowMs, setWindowMs] = useState<WindowMs>(stored);
  const save = (next: WindowMs) => {
    setWindowMs(next);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      /* armazenamento indisponível: vale só nesta visita */
    }
  };
  return [windowMs, save];
}
