import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IdentityStep } from '../IdentityStep';
import { buildMockMagazine } from '../../../templates-gallery/mockMagazine';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('../../MagazineClientPicker', () => ({ MagazineClientPicker: () => <div /> }));
vi.mock('../../BrandColorPicker', () => ({ BrandColorPicker: () => <div /> }));

function renderStep() {
  const magazine = buildMockMagazine('editorial-vogue');
  const onBranding = vi.fn();
  render(
    <IdentityStep
      magazine={{
        ...magazine,
        branding: {
          ...magazine.branding,
          clientCrmId: 'crm-1',
          clientName: 'Nome do CRM',
          clientLogoUrl: 'https://crm.example.com/logo.png',
        },
      }}
      onTitle={vi.fn()}
      onSubtitle={vi.fn()}
      onBranding={onBranding}
    />,
  );
  return onBranding;
}

describe('IdentityStep — ajuste manual dos dados vindos do CRM', () => {
  it('muda só o campo editado, sem desfazer o vínculo com o cliente do CRM', () => {
    const onBranding = renderStep();
    fireEvent.change(screen.getByLabelText('Nome do cliente'), {
      target: { value: 'Nome Fantasia' },
    });
    fireEvent.change(screen.getByLabelText('URL do logo do cliente'), {
      target: { value: 'https://cdn.example.com/novo.png' },
    });
    expect(onBranding.mock.calls).toEqual([
      [{ clientName: 'Nome Fantasia' }],
      [{ clientLogoUrl: 'https://cdn.example.com/novo.png' }],
    ]);
  });

  it('campo apagado vira nulo, não texto vazio', () => {
    const onBranding = renderStep();
    fireEvent.change(screen.getByLabelText('URL do logo do cliente'), { target: { value: '' } });
    expect(onBranding).toHaveBeenCalledWith({ clientLogoUrl: null });
  });
});
