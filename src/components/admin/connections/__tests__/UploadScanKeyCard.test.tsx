import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { validateSecretName } from '../secretWhitelist';
import { UploadScanKeyCard } from '../UploadScanKeyCard';

const { list } = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('@/hooks/admin', () => ({ useSecretsManager: () => ({ secrets: [], list }) }));
vi.mock('../SecretField', () => ({
  SecretField: ({ secretName }: { secretName: string }) => <p>{secretName}</p>,
}));

describe('chave do antivírus em /admin/conexoes', () => {
  it('tem campo próprio e carrega o estado atual', () => {
    render(<UploadScanKeyCard />);

    expect(screen.getByText('VIRUSTOTAL_API_KEY')).toBeInTheDocument();
    expect(list).toHaveBeenCalled();
  });

  it('o nome é aceito para gravação', () => {
    expect(validateSecretName('VIRUSTOTAL_API_KEY')).toEqual({ ok: true });
  });
});
