import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  duplicateDateForm,
  EMPTY_DATE_FORM,
  toDateForm,
  useAdminDates,
  useSaveDate,
  type DateForm,
} from '@/hooks/calendar/useCommemorativeDateAdmin';
import { DateAdminForm } from './DateAdminForm';

export function DateAdminDialog() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<DateForm | null>(null);
  const dates = useAdminDates(open);
  const save = useSaveDate();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setForm(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Gerenciar datas
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {form ? (form.id ? 'Editar data' : 'Nova data') : 'Datas do calendário'}
          </DialogTitle>
          <DialogDescription>
            Datas não são excluídas: desative a que não vale mais.
          </DialogDescription>
        </DialogHeader>

        {form ? (
          <DateAdminForm
            form={form}
            onChange={setForm}
            onCancel={() => setForm(null)}
            isSaving={save.isPending}
            onSave={() => save.mutate(form, { onSuccess: () => setForm(null) })}
          />
        ) : dates.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : dates.isError ? (
          <div role="alert" className="space-y-2 text-sm">
            <p className="text-destructive">Não foi possível carregar as datas.</p>
            <Button size="sm" variant="outline" onClick={() => dates.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            <Button size="sm" onClick={() => setForm(EMPTY_DATE_FORM)}>
              Nova data
            </Button>
            {dates.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhuma data cadastrada.</p>
            )}
            <ul className="divide-y rounded-lg border">
              {(dates.data ?? []).map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
                  <Switch
                    aria-label={`Ativa: ${row.name}`}
                    checked={row.is_active !== false}
                    disabled={save.isPending}
                    onCheckedChange={(isActive) => save.mutate({ ...toDateForm(row), isActive })}
                  />
                  <Button size="sm" variant="ghost" onClick={() => setForm(toDateForm(row))}>
                    Editar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setForm(duplicateDateForm(row))}>
                    Duplicar
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
