import { describe, it, expect, beforeEach } from 'vitest';
import { getSessionSavedAt, saveSession, clearSession } from '../useWizardPersistence';
import type { SimulatorWizardState } from '@/types/domain/simulator-wizard';

const KEY = 'simulator_wizard_session';

function stateWithProduct() {
  return {
    selectedProduct: { id: 'p1', name: 'Caneca' },
    quantity: 100,
    personalizations: [],
    currentStep: 'location',
  } as unknown as SimulatorWizardState;
}

describe('getSessionSavedAt', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('devolve null quando não há rascunho', () => {
    expect(getSessionSavedAt()).toBeNull();
  });

  it('devolve a data de gravação do rascunho válido', () => {
    saveSession(stateWithProduct());
    const savedAt = getSessionSavedAt();
    expect(typeof savedAt).toBe('number');
    expect(Math.abs(Date.now() - (savedAt!))).toBeLessThan(5000);
  });

  it('devolve null quando o rascunho passou de 2 horas', () => {
    saveSession(stateWithProduct());
    const raw = JSON.parse(localStorage.getItem(KEY)!);
    localStorage.setItem(KEY, JSON.stringify({ ...raw, savedAt: Date.now() - 3 * 60 * 60 * 1000 }));
    expect(getSessionSavedAt()).toBeNull();
  });

  it('devolve null quando o rascunho está corrompido', () => {
    localStorage.setItem(KEY, '{nao-json');
    expect(getSessionSavedAt()).toBeNull();
  });

  it('some junto com clearSession', () => {
    saveSession(stateWithProduct());
    clearSession();
    expect(getSessionSavedAt()).toBeNull();
  });
});
