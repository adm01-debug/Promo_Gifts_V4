import { useEffect, useState, type FormEvent } from 'react';
import { BellOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { logger } from '@/lib/logger';
import { brasiliaToUtc, utcToBrasilia } from '@/lib/notifications/dnd';
import { mergeProfilePreferences } from '@/lib/profile-preferences';

const DEFAULT_START = '22:00';
const DEFAULT_END = '07:00';

function readDnd(preferences: unknown) {
  const prefs = new Map(
    preferences && typeof preferences === 'object' ? Object.entries(preferences) : [],
  );
  const time = (key: string, fallback: string) => {
    const value: unknown = prefs.get(key);
    return (typeof value === 'string' && utcToBrasilia(value)) || fallback;
  };
  return {
    enabled: prefs.get('dnd_enabled') === true,
    start: time('dnd_start', DEFAULT_START),
    end: time('dnd_end', DEFAULT_END),
  };
}

export function DoNotDisturbCard() {
  const { user, profile, refreshProfile } = useAuth();
  const [form, setForm] = useState(() => readDnd(profile?.preferences));
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm(readDnd(profile?.preferences));
  }, [profile?.preferences]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    if (!form.start || !form.end || form.start === form.end) {
      toast.error('Informe um início e um fim diferentes.');
      return;
    }
    setIsSaving(true);
    try {
      await mergeProfilePreferences(user.id, {
        dnd_enabled: form.enabled,
        dnd_start: brasiliaToUtc(form.start),
        dnd_end: brasiliaToUtc(form.end),
      });
      await refreshProfile();
      toast.success('Não perturbe salvo.');
    } catch (error) {
      logger.error('[DoNotDisturbCard] falha ao salvar', error);
      toast.error('Não foi possível salvar. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!profile) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <BellOff className="h-5 w-5 text-primary" /> Não perturbe
        </CardTitle>
        <CardDescription>
          No período escolhido (horário de Brasília) o sistema não envia avisos. Os urgentes
          continuam chegando.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="dnd-enabled">Ativar não perturbe</Label>
            <Switch
              id="dnd-enabled"
              checked={form.enabled}
              onCheckedChange={(enabled) => setForm((f) => ({ ...f, enabled }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dnd-start">Das</Label>
              <Input
                id="dnd-start"
                type="time"
                value={form.start}
                disabled={!form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dnd-end">Até</Label>
              <Input
                id="dnd-end"
                type="time"
                value={form.end}
                disabled={!form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={isSaving || !user} className="gap-2">
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar horário
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
