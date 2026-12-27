import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/ui/use-toast';
import { logger } from '@/lib/logger';

interface LogoutEverywhereDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Derruba as sessões da própria pessoa em todos os aparelhos. O "Sair" do menu encerra só este. */
export function LogoutEverywhereDialog({ open, onOpenChange }: LogoutEverywhereDialogProps) {
  const { signOut } = useAuth();
  const { toast } = useToast();
  const [isLeaving, setIsLeaving] = useState(false);

  const handleConfirm = async () => {
    setIsLeaving(true);
    try {
      await signOut({ allDevices: true });
    } catch (error) {
      logger.error('[LogoutEverywhereDialog] falha ao encerrar as sessões:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível encerrar as outras sessões. Tente novamente.',
        variant: 'destructive',
      });
    } finally {
      setIsLeaving(false);
      onOpenChange(false);
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      onConfirm={handleConfirm}
      title="Sair de todos os aparelhos?"
      description="Sua conta será desconectada em todos os computadores e celulares, inclusive neste. O botão Sair do menu encerra só este aparelho."
      confirmText="Sair de todos"
      variant="warning"
      loading={isLeaving}
    />
  );
}
