import { useState, type FormEvent, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { verifyTotp } from '@/lib/auth/verifyTotp';

interface TotpCodeFormProps {
  id: string;
  submitLabel: string;
  onVerified: () => Promise<void>;
  /** Botão secundário (cancelar, sair). */
  secondary: ReactNode;
}

export function TotpCodeForm({ id, submitLabel, onVerified, secondary }: TotpCodeFormProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    const failure = await verifyTotp(code);
    if (failure) {
      setError(failure);
      setCode('');
    } else {
      await onVerified();
    }
    setBusy(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={id}>Código de 6 dígitos do aplicativo autenticador</Label>
        <Input
          id={id}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          className="text-center font-mono text-xl tracking-[0.4em]"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {secondary}
        <Button type="submit" disabled={code.length !== 6 || busy} className="gap-2">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
