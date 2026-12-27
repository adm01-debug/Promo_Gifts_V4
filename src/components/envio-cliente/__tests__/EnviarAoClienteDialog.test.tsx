import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  emitir: vi.fn(),
  listar: vi.fn(),
  canais: vi.fn(),
  contatos: [{ id: 'cont-1', name: 'Ana', cargo: null, email: null, phone: '11999990000' }],
}));

vi.mock('@/lib/envio-cliente/emissao', () => ({
  AVISO_INDISPONIVEL: 'Envio ainda não disponível.',
  emitirEnvio: mocks.emitir,
  listarEnvios: mocks.listar,
}));
vi.mock('@/lib/envio-cliente/consultas', () => ({
  consultarCanais: mocks.canais,
  listarCadencias: async () => [],
}));
vi.mock('@/hooks/crm/useClientContacts', () => ({
  useClientContacts: () => ({ data: mocks.contatos }),
}));
vi.mock('@/components/quotes/CompanyContactSelector', () => ({
  CompanyContactSelector: () => <div data-testid="seletor-contato" />,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { EnviarAoClienteDialog } from '../EnviarAoClienteDialog';

function tela(props: Partial<Parameters<typeof EnviarAoClienteDialog>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <EnviarAoClienteDialog
        open
        onOpenChange={() => undefined}
        tipo="imagem_magic_up"
        materialId="ger-1"
        titulo="Caneca"
        empresaInicial="emp-1"
        contatoInicial="cont-1"
        arquivo={async () => new Blob(['x'])}
        {...props}
      />
    </QueryClientProvider>,
  );
}

const enviar = () => screen.getByRole('button', { name: /^(Enviar|Pedido registrado)$/ });

beforeEach(() => {
  mocks.emitir.mockReset().mockResolvedValue({ ok: true });
  mocks.listar.mockReset().mockResolvedValue([]);
  mocks.canais.mockReset().mockResolvedValue(null);
});

describe('EnviarAoClienteDialog', () => {
  it('contato sem e-mail deixa só o WhatsApp e não mostra SMS', () => {
    tela();
    expect(screen.getByText('(contato sem canal)')).toBeInTheDocument();
    expect(screen.queryByText(/sms/i)).toBeNull();
  });

  it('clique repetido pede um envio só', async () => {
    tela();
    fireEvent.click(enviar());
    fireEvent.click(enviar());
    await waitFor(() => expect(enviar()).toHaveTextContent('Pedido registrado'));
    expect(enviar()).toBeDisabled();
    expect(mocks.emitir).toHaveBeenCalledTimes(1);
    expect(mocks.emitir.mock.calls[0]?.[0]).toMatchObject({
      contatoId: 'cont-1',
      canais: ['whatsapp'],
      cadencia: null,
    });
  });

  it('não liberado: mostra o aviso, mantém o texto e repete com o mesmo pedido', async () => {
    mocks.emitir.mockResolvedValue({ ok: false, aviso: 'Envio ainda não liberado.' });
    tela();
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Meu texto' } });
    fireEvent.click(enviar());
    expect(await screen.findByRole('alert')).toHaveTextContent('Envio ainda não liberado.');
    expect(screen.getByLabelText('Mensagem')).toHaveValue('Meu texto');
    expect(screen.getByTestId('envio-previa')).toHaveTextContent('Meu texto');
    fireEvent.click(enviar());
    await waitFor(() => expect(mocks.emitir).toHaveBeenCalledTimes(2));
    const [primeiro, segundo] = mocks.emitir.mock.calls.map((c) => c[0].envioId);
    expect(segundo).toBe(primeiro);
  });

  it('sem a tabela no banco: indisponível e sem botão de envio', async () => {
    mocks.listar.mockResolvedValue(null);
    tela();
    expect(await screen.findByRole('status')).toHaveTextContent('Envio ainda não disponível.');
    expect(enviar()).toBeDisabled();
  });

  it('mostra a situação por canal com o motivo em português', async () => {
    mocks.listar.mockResolvedValue([
      {
        envio_id: 'e1',
        singu_contato_id: 'cont-1',
        criado_em: '2027-01-11T13:00:00Z',
        canais: [
          { canal: 'email', situacao: 'falhou', motivo_codigo: 'vendedor_sem_conta' },
          { canal: 'whatsapp', situacao: 'a_caminho', motivo_codigo: null },
        ],
      },
    ]);
    tela();
    expect(
      await screen.findByText(/E-mail: falhou \(vendedor sem conta de e-mail\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/WhatsApp: a caminho/)).toBeInTheDocument();
  });

  it('na revista só envia depois de anexar o PDF', () => {
    tela({ tipo: 'revista', arquivo: undefined });
    expect(enviar()).toBeDisabled();
    const pdf = new File(['%PDF-1.4'], 'revista.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('PDF da revista'), { target: { files: [pdf] } });
    expect(screen.getByTestId('envio-previa')).toHaveTextContent('revista.pdf');
  });
});
