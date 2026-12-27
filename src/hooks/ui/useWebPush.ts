import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import {
  currentEndpoint,
  detectPushSupport,
  deviceLabel,
  PushPermissionError,
  subscribeThisDevice,
  unsubscribeThisDevice,
} from '@/lib/push/webPush';

export interface PushDevice {
  id: string;
  label: string;
  endpoint: string;
  created_at: string;
  last_success_at: string | null;
}

export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

interface ConfigResponse {
  available: boolean;
  publicKey?: string;
  devices?: PushDevice[];
  quiet?: QuietHours;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  // Sem repetição: registrar ou testar duas vezes não ajuda ninguém.
  const { data, error } = await invokeEdge<T>('web-push', { body, maxRetries: 0 });
  if (error) throw Object.assign(new Error(error.message), { status: error.status });
  if (!data) throw new Error('resposta_vazia');
  return data;
}

async function loadConfig(): Promise<ConfigResponse> {
  try {
    return await call<ConfigResponse>({ action: 'config' });
  } catch (error) {
    // Função ainda não publicada: o gateway responde 404 (ou o navegador barra o preflight).
    const status: unknown = error instanceof Error ? Reflect.get(error, 'status') : null;
    if (status === 404 || status === 0) return { available: false };
    throw error;
  }
}

export function useWebPush() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const support = detectPushSupport();
  const queryKey = ['web-push', user?.id];

  const query = useQuery({
    queryKey,
    enabled: !!user,
    retry: false,
    queryFn: async () => ({
      ...(await loadConfig()),
      thisEndpoint: support === 'supported' ? await currentEndpoint() : null,
    }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const activate = useMutation({
    mutationFn: async (publicKey: string) => {
      const subscription = await subscribeThisDevice(publicKey);
      await call({ action: 'register', ...subscription, label: deviceLabel(navigator.userAgent) });
    },
    onSuccess: () => toast.success('Notificações ativadas neste aparelho'),
    onError: (error) =>
      toast.error(
        error instanceof PushPermissionError
          ? 'O navegador bloqueou as notificações. Libere nas permissões do site e tente de novo.'
          : 'Não foi possível ativar neste aparelho',
      ),
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: async (device: PushDevice) => {
      await call({ action: 'remove', deviceId: device.id });
      if (device.endpoint === query.data?.thisEndpoint) await unsubscribeThisDevice();
    },
    onSuccess: () => toast.success('Aparelho removido'),
    onError: () => toast.error('Não foi possível remover o aparelho'),
    onSettled: refresh,
  });

  const test = useMutation({
    mutationFn: (device: PushDevice) =>
      call<{ outcome?: string }>({ action: 'test', deviceId: device.id }),
    onSuccess: ({ outcome }) => {
      if (outcome === 'sent') toast.success('Teste enviado');
      else if (outcome === 'gone')
        toast.error('Este aparelho não aceita mais avisos. Ative de novo.');
      else toast.error('O teste não saiu');
    },
    onError: () => toast.error('O teste não saiu'),
    onSettled: refresh,
  });

  const saveQuiet = useMutation({
    mutationFn: (quiet: QuietHours) => call({ action: 'quiet', ...quiet }),
    onSuccess: () => toast.success('Horário de silêncio salvo'),
    onError: () => toast.error('Não foi possível salvar o horário de silêncio'),
    onSettled: refresh,
  });

  return { support, query, activate, remove, test, saveQuiet };
}
