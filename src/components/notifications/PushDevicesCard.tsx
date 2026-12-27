import { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { type QuietHours, useWebPush } from '@/hooks/ui/useWebPush';

function QuietHoursForm({
  saved,
  saving,
  onSave,
}: {
  saved: QuietHours;
  saving: boolean;
  onSave: (quiet: QuietHours) => void;
}) {
  const [quiet, setQuiet] = useState<QuietHours>({
    enabled: saved.enabled,
    start: saved.start || '20:00',
    end: saved.end || '08:00',
  });
  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex items-center justify-between">
        <Label htmlFor="push-quiet" className="text-sm font-normal">
          Horário de silêncio
        </Label>
        <Switch
          id="push-quiet"
          checked={quiet.enabled}
          onCheckedChange={(enabled) => setQuiet({ ...quiet, enabled })}
        />
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="time"
          aria-label="Início do silêncio"
          value={quiet.start}
          onChange={(event) => setQuiet({ ...quiet, start: event.target.value })}
        />
        <span className="text-sm text-muted-foreground">às</span>
        <Input
          type="time"
          aria-label="Fim do silêncio"
          value={quiet.end}
          onChange={(event) => setQuiet({ ...quiet, end: event.target.value })}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={saving || !quiet.start || !quiet.end}
          onClick={() => onSave(quiet)}
        >
          Salvar
        </Button>
      </div>
    </div>
  );
}

function Body() {
  const { support, query, activate, remove, test, saveQuiet } = useWebPush();

  if (query.isError) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">Não foi possível carregar os aparelhos.</span>
        <Button size="sm" variant="outline" onClick={() => query.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (!query.data) return <p className="text-sm text-muted-foreground">Carregando aparelhos...</p>;

  const { available, publicKey, devices = [], quiet, thisEndpoint } = query.data;
  if (!available || !publicKey) {
    return <p className="text-sm text-muted-foreground">Ainda não disponível.</p>;
  }
  const active = devices.some((device) => device.endpoint === thisEndpoint);

  return (
    <div className="space-y-4">
      {support === 'ios-needs-install' && (
        <p className="text-sm text-muted-foreground">
          No iPhone e no iPad, os avisos só chegam com o sistema instalado: toque em Compartilhar,
          escolha “Adicionar à Tela de Início”, abra pelo ícone e ative aqui.
        </p>
      )}
      {support === 'unsupported' && (
        <p className="text-sm text-muted-foreground">
          Este navegador não recebe notificações. Use Chrome, Edge, Firefox ou Safari atualizado.
        </p>
      )}
      {support === 'supported' && !active && (
        <Button size="sm" disabled={activate.isPending} onClick={() => activate.mutate(publicKey)}>
          {activate.isPending ? 'Ativando...' : 'Ativar neste aparelho'}
        </Button>
      )}

      {devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum aparelho ativado.</p>
      ) : (
        <ul className="space-y-2">
          {devices.map((device) => (
            <li key={device.id} className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">
                {device.label}
                {device.endpoint === thisEndpoint && (
                  <span className="text-muted-foreground"> (este aparelho)</span>
                )}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={test.isPending}
                  onClick={() => test.mutate(device)}
                >
                  Enviar teste
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(device)}
                >
                  Remover
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {quiet && (
        <QuietHoursForm saved={quiet} saving={saveQuiet.isPending} onSave={saveQuiet.mutate} />
      )}
    </div>
  );
}

/** Aparelhos que recebem as notificações mesmo com o sistema fechado. */
export function PushDevicesCard() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Smartphone className="h-5 w-5 text-primary" />
          Neste aparelho
        </CardTitle>
        <CardDescription>Receba os avisos no computador ou no celular.</CardDescription>
      </CardHeader>
      <CardContent>
        <Body />
      </CardContent>
    </Card>
  );
}
